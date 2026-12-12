// 人物卡工坊 · 原生外壳
// 单文件 EXE：WebView2 托管库、原生加载器、界面 HTML、图标全部内嵌，运行时释放到本地应用目录。
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Windows.Forms;

namespace CharacterForge
{
    internal static class Program
    {
        const string AppId = "人物卡工坊";
        const string VirtualHost = "app.local";

        static string AppRoot;
        static string LogPath;
        static byte[] HtmlBytes;

        static void Log(string msg)
        {
            try
            {
                if (LogPath == null)
                    LogPath = Path.Combine(Path.GetTempPath(), "characterforge.log");
                File.AppendAllText(LogPath,
                    DateTime.Now.ToString("HH:mm:ss.fff") + "  " + msg + Environment.NewLine);
            }
            catch { }
        }

        /// <summary>
        /// 找一个真正可写的应用目录。优先用标准的 LocalAppData，
        /// 遇到权限受限（受限账户、组策略、容器）就退到 exe 同目录，再退到临时目录。
        /// </summary>
        static string ResolveRoot()
        {
            var candidates = new List<string>();

            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (!string.IsNullOrEmpty(local))
                candidates.Add(Path.Combine(local, "CharacterForge"));

            candidates.Add(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "CharacterForgeData"));
            candidates.Add(Path.Combine(Path.GetTempPath(), "CharacterForge"));

            foreach (string dir in candidates)
            {
                try
                {
                    Directory.CreateDirectory(dir);
                    string probe = Path.Combine(dir, ".write-probe");
                    File.WriteAllText(probe, "ok");
                    File.Delete(probe);
                    Log("data root = " + dir);
                    return dir;
                }
                catch (Exception ex)
                {
                    Log("skip " + dir + " -> " + ex.GetType().Name);
                }
            }
            throw new IOException("没有可写的应用目录（试过 LocalAppData / exe 同目录 / 临时目录）");
        }

        [STAThread]
        static void Main()
        {
            Log("=== start === exe=" + Assembly.GetExecutingAssembly().Location);

            // WebView2 的托管库是内嵌的，第一次用到时才从资源里解出来
            AppDomain.CurrentDomain.AssemblyResolve += ResolveEmbedded;
            Log("AssemblyResolve hooked");

            try
            {
                AppRoot = ResolveRoot();
                HideFolder(AppRoot);

                string loaderDir = Path.Combine(AppRoot, "bin");
                Directory.CreateDirectory(loaderDir);

                // 界面不落盘：直接从内嵌资源读进内存，后面由请求拦截发给 WebView2
                HtmlBytes = ReadResource("app.html");
                Log("html in memory: " + HtmlBytes.Length + " bytes");

                Log("extracting loader");
                Extract("WebView2Loader.dll", Path.Combine(loaderDir, "WebView2Loader.dll"));

                // 清掉旧版本留下的 app\index.html
                try { Directory.Delete(Path.Combine(AppRoot, "app"), true); } catch { }

                Run(loaderDir);
                Log("Run returned");
            }
            catch (Exception ex)
            {
                Log("FATAL: " + ex);
                MessageBox.Show(
                    "启动失败：\n\n" + ex,
                    AppId,
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
        }

        static Assembly ResolveEmbedded(object sender, ResolveEventArgs args)
        {
            string name = new AssemblyName(args.Name).Name;
            string res = null;

            if (name == "Microsoft.Web.WebView2.Core") res = "WebView2.Core.dll";
            else if (name == "Microsoft.Web.WebView2.WinForms") res = "WebView2.WinForms.dll";
            if (res == null) return null;

            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(res))
            {
                if (s == null) return null;
                byte[] buf = new byte[s.Length];
                int read = 0;
                while (read < buf.Length)
                {
                    int n = s.Read(buf, read, buf.Length - read);
                    if (n <= 0) break;
                    read += n;
                }
                return Assembly.Load(buf);
            }
        }

        static void Extract(string resourceName, string targetPath)
        {
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName))
            {
                if (s == null) throw new FileNotFoundException("缺少内嵌资源：" + resourceName);
                using (FileStream f = File.Create(targetPath))
                {
                    s.CopyTo(f);
                }
            }
        }

        static byte[] ReadResource(string resourceName)
        {
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(resourceName))
            {
                if (s == null) throw new FileNotFoundException("缺少内嵌资源：" + resourceName);
                using (MemoryStream ms = new MemoryStream())
                {
                    s.CopyTo(ms);
                    return ms.ToArray();
                }
            }
        }

        static void HideFolder(string dir)
        {
            try
            {
                File.SetAttributes(dir, File.GetAttributes(dir) | FileAttributes.Hidden);
            }
            catch { }
        }

        // 单独一个方法：Main 本身不能碰到 WebView2 类型，
        // 否则 JIT 编译 Main 时就要解析程序集，赶在 AssemblyResolve 注册之前。
        [MethodImpl(MethodImplOptions.NoInlining)]
        static void Run(string loaderDir)
        {
            Microsoft.Web.WebView2.Core.CoreWebView2Environment.SetLoaderDllFolderPath(loaderDir);

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            var form = new Form
            {
                Text = AppId,
                ClientSize = new Size(1460, 920),
                MinimumSize = new Size(1100, 700),
                StartPosition = FormStartPosition.CenterScreen,
                BackColor = Color.FromArgb(11, 10, 24),
            };

            try
            {
                using (Stream iconStream = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.ico"))
                {
                    if (iconStream != null) form.Icon = new Icon(iconStream);
                }
            }
            catch
            {
                // 图标失败不影响使用
            }

            var web = new Microsoft.Web.WebView2.WinForms.WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = Color.FromArgb(11, 10, 24),
            };
            form.Controls.Add(web);

            string dataDir = Path.Combine(AppRoot, "WebView2Data");

            form.Shown += async (sender, e) =>
            {
                try
                {
                    var env = await Microsoft.Web.WebView2.Core.CoreWebView2Environment
                        .CreateAsync(null, dataDir, null);
                    await web.EnsureCoreWebView2Async(env);

                    var core = web.CoreWebView2;

                    // 去掉一切"浏览器感"
                    core.Settings.AreDevToolsEnabled = false;
                    core.Settings.AreDefaultContextMenusEnabled = false;
                    core.Settings.IsStatusBarEnabled = false;
                    core.Settings.IsZoomControlEnabled = false;
                    core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                    core.Settings.IsPasswordAutosaveEnabled = false;
                    core.Settings.IsGeneralAutofillEnabled = false;

                    // 应用内的外链（数据来源）交给系统浏览器
                    core.NewWindowRequested += (s2, args) =>
                    {
                        args.Handled = true;
                        try { System.Diagnostics.Process.Start(args.Uri); } catch { }
                    };

                    // 界面从内存返回：不再把 index.html 写到磁盘。
                    // origin 依然是 https://app.local，localStorage 照常可用。
                    core.AddWebResourceRequestedFilter(
                        "https://" + VirtualHost + "/*",
                        Microsoft.Web.WebView2.Core.CoreWebView2WebResourceContext.All);
                    core.WebResourceRequested += (s2, args) =>
                    {
                        try
                        {
                            if (args.Request.Uri.StartsWith("https://" + VirtualHost + "/",
                                    StringComparison.OrdinalIgnoreCase))
                            {
                                args.Response = env.CreateWebResourceResponse(
                                    new MemoryStream(HtmlBytes),
                                    200,
                                    "OK",
                                    "Content-Type: text/html; charset=utf-8");
                            }
                        }
                        catch (Exception ex)
                        {
                            Log("resource error: " + ex.Message);
                        }
                    };

                    core.Navigate("https://" + VirtualHost + "/index.html");
                }
                catch (Exception ex)
                {
                    MessageBox.Show(
                        "界面加载失败：\n\n" + ex.Message +
                        "\n\n如果提示缺少 WebView2 运行时，请安装 Microsoft Edge WebView2 Runtime。",
                        AppId,
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    form.Close();
                }
            };

            Application.Run(form);
        }
    }
}
