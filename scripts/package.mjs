import {spawnSync} from 'node:child_process';
if(process.env.SKIP_SOURCE_PACKAGE==='1')process.exit(0);
const result=spawnSync(process.platform==='win32'?'python':'python3',['scripts/package.py'],{stdio:'inherit'});
if(result.error){console.error('請先安裝 Python 3.12+，以建立完整專案下載包。');process.exit(1)}process.exit(result.status??1);
