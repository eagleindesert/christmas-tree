import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import JavaScriptObfuscator from 'javascript-obfuscator';

/**
 * 애플리케이션 자체 번들 청크에만 난독화를 적용하고,
 * 이미 공개된 공식 라이브러리(vendor-* 청크)는 제외한다.
 */
function obfuscateAppChunks(): Plugin {
  return {
    name: 'obfuscate-app-chunks',
    apply: 'build',
    enforce: 'post',
    renderChunk(code, chunk) {
      if (chunk.name.startsWith('vendor')) {
        return null;
      }

      const obfuscated = JavaScriptObfuscator.obfuscate(code, {
        compact: true,
        controlFlowFlattening: false,
        deadCodeInjection: false,
        identifierNamesGenerator: 'hexadecimal',
        numbersToExpressions: true,
        renameGlobals: false,
        rotateStringArray: true,
        selfDefending: false,
        shuffleStringArray: true,
        simplify: true,
        sourceMap: false,
        splitStrings: true,
        splitStringsChunkLength: 10,
        stringArray: true,
        stringArrayEncoding: ['base64'],
        stringArrayThreshold: 0.75,
        unicodeEscapeSequence: false,
      });

      return {
        code: obfuscated.getObfuscatedCode(),
        map: null,
      };
    },
  };
}

export default defineConfig({
  // 호스트 Nginx 접두 경로(예: /christmas-tree) 및 직접 접근 모두 동적 대응하기 위해 상대 경로 사용
  base: './',
  plugins: [react(), obfuscateAppChunks()],
  server: {
    host: true,
    port: 5173,
  },
  esbuild: {
    drop: ['console', 'debugger'],
  },
  build: {
    target: 'es2020',
    sourcemap: false,
    minify: 'esbuild',
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return undefined;
          }
          if (id.includes('/three/')) {
            return 'vendor-three';
          }
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/lucide-react/')) {
            return 'vendor-icons';
          }
          return 'vendor';
        },
      },
    },
  },
});
