import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // 相对路径：这样 dist 既能被 Electron 的 app:// 协议加载，也能直接 file:// 打开
  base: './',
  plugins: [react()],
  server: {
    port: 5273,
    strictPort: false,
    open: false,
  },
});
