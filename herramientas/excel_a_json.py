from pathlib import Path
import json,sys,pandas as pd

def limpio(v):
 if pd.isna(v): return ''
 if hasattr(v,'strftime'): return v.strftime('%Y-%m-%d')
 if isinstance(v,(int,float)): return int(v) if float(v).is_integer() else float(v)
 return str(v).strip()

x=Path(sys.argv[1]);out=x.parent.parent/'data';out.mkdir(exist_ok=True)
for hoja,nombre in [('PROYECTOS','proyectos.json'),('CRONOGRAMA','cronograma.json')]:
 d=pd.read_excel(x,sheet_name=hoja)
 for c in d.columns:d[c]=d[c].map(limpio)
 (out/nombre).write_text(json.dumps(d.to_dict('records'),ensure_ascii=False,indent=2),encoding='utf-8')
print('JSON actualizados en',out)
