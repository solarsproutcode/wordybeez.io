import { defineConfig } from "vite";

export default defineConfig({
    // index.html out file will start with a relative path for script
    base: "./",
    server: {
        port: 3001,
        // send /api requests to the express server (server.js) during dev
        proxy: { "/api": "http://localhost:3000" },
    },
    build: {
        // no source maps in the built game: they'd ship the original source (comments, dev mode
        // code) to every player. the dev server still has them for debugging
        sourcemap: false,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes("node_modules/kaplay")) {
                        return "kaplay";
                    }
                },
            },
        },
    },
    plugins: [
        
    ],
});