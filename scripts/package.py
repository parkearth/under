from pathlib import Path
import zipfile
root=Path(__file__).resolve().parent.parent
out=root/'public/release/TaipeiUnderCity_v1.7.0_sensor_ar_labels_source.zip';out.parent.mkdir(parents=True,exist_ok=True)
exclude={'node_modules','dist','.git','.openai','.venv','__pycache__','.pytest_cache','release','test-results'}
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
 for p in root.rglob('*'):
  rel=p.relative_to(root)
  if not p.is_file() or any(k in exclude for k in rel.parts) or rel.parts[0]=='data' or p.name in ('.env','tsconfig.tsbuildinfo'):continue
  z.write(p,'TaipeiUnderCity/'+str(rel))
print('Source package:',out.name)
