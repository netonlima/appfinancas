// Fonte usada para gerar lib/write-excel-file.min.js (biblioteca write-excel-file 4.1.1).
// Para gerar de novo:
//   npm i write-excel-file@4.1.1 esbuild
//   npx esbuild entry.js --bundle --minify --format=iife --target=es2019 --outfile=write-excel-file.min.js --legal-comments=inline
import w from 'write-excel-file/browser';
window.writeExcelFile = w;
