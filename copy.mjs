import fs from 'fs'; fs.cpSync('dist','docs',{recursive:true}); fs.writeFileSync('docs/.nojekyll','');
