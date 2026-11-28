#!/usr/bin/env python3
"""复用项目既有 Word 样式，导出 Markdown；不改写内容或覆盖作者批注。"""
from pathlib import Path
from copy import deepcopy
import difflib, hashlib, json, re, zipfile
from lxml import etree as ET

import argparse, tempfile

BASE=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description='将小说 Markdown 按既有样式导出 Word，并自动核对完整内容。')
parser.add_argument('source',nargs='?',type=Path,help='源 Markdown；省略时选取编号最高的版本')
parser.add_argument('--reference',type=Path,help='排版参考 Word；默认选择已有的无批注版本')
parser.add_argument('--output',type=Path,help='输出 Word；默认与源 Markdown 同名')
parser.add_argument('--replace',action='store_true',help='更新同版本已有的无批注 Word；含批注或修订时仍不覆盖')
args=parser.parse_args()
def version_key(p):return tuple(int(x) for x in p.name[1:].split('.'))
versions=sorted((p for p in BASE.iterdir() if p.is_dir() and re.fullmatch(r'v\d+(?:\.\d+)+',p.name)),key=version_key)
SRC=args.source.resolve() if args.source else next(p/'全篇概略稿.md' for p in reversed(versions) if (p/'全篇概略稿.md').exists())
OUT=args.output.resolve() if args.output else SRC.with_suffix('.docx')
def has_comments_or_revisions(path):
    with zipfile.ZipFile(path) as z:
        if any('comments' in n.lower() for n in z.namelist()):return True
        s=z.read('word/document.xml')
        return bool(re.search(rb'<w:(?:ins|del|moveFrom|moveTo)\b',s))
if args.reference:REF=args.reference.resolve()
else:
    choices=[p/'全篇概略稿.docx' for p in reversed(versions) if (p/'全篇概略稿.docx').exists() and (p/'全篇概略稿.docx').resolve()!=OUT.resolve()]
    REF=next((p for p in choices if not has_comments_or_revisions(p)),None)
    if REF is None:raise SystemExit('没有可复用的无批注排版参考，请通过 --reference 指定。')
if OUT.exists():
    if not args.replace:raise SystemExit('目标 Word 已存在，未覆盖；更新无批注副本时使用 --replace。')
    if has_comments_or_revisions(OUT):raise SystemExit('目标 Word 含批注或修订，已保留。请在新的编号版本中导出。')
assert SRC.exists() and REF.exists()
assert REF.resolve()!=OUT.resolve(), '输出不能覆盖排版参考'
TMP=Path(tempfile.mkdtemp(prefix='novel-word-'))
STAGED=TMP/'result.docx'
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
NS={'w':W}
def q(s): return '{'+W+'}'+s
def digest(p): return hashlib.sha256(p.read_bytes()).hexdigest()

source=SRC.read_text()
source_hash=digest(SRC)
reference_hash=digest(REF)

def plain(s): return re.sub(r'\*\*(.*?)\*\*',r'\1',s).replace('`','')

specs=[]
lines=source.splitlines();i=0;intro=True
while i<len(lines):
    line=lines[i].strip();i+=1
    if not line or line in ['<details>','</details>']:continue
    if line.startswith('<summary>'):
        specs.append(('p','EvidenceHeading',re.sub(r'</?summary>','',line)))
    elif line.startswith('|'):
        rows=[line]
        while i<len(lines) and lines[i].strip().startswith('|'):
            rows.append(lines[i].strip());i+=1
        cells=[[c.strip() for c in row.strip('|').split('|')] for row in rows]
        cells=[row for row in cells if not all(re.fullmatch(r':?-+:?',c) for c in row)]
        specs.append(('table',cells))
    elif line.startswith('#'):
        m=re.match(r'^(#{1,4})\s+(.+)$',line);assert m,line
        level=len(m[1]);role='Title' if level==1 else 'Heading'+str(level-1)
        if level==2:intro=False
        specs.append(('p',role,m[2]))
    elif line.startswith('>'):
        text=line[1:].lstrip()
        if text:specs.append(('p','Evidence',text))
    elif re.match(r'^\d+\. ',line):specs.append(('p','Testimony',line))
    elif line.startswith('- '):specs.append(('p','Choice','• '+line[2:]))
    elif line.startswith('【') and line.endswith('】'):specs.append(('p','Stage',line))
    elif line.startswith('**') and line.endswith('**'):specs.append(('p','RecordLabel',line))
    else:specs.append(('p','FrontMatter' if intro else 'Normal',line))

with zipfile.ZipFile(REF) as z:
    infos=z.infolist();parts={info.filename:z.read(info.filename) for info in infos}
assert not any('comments' in name.lower() for name in parts), '参考稿应为无批注副本'
tree=ET.fromstring(parts['word/document.xml'])
body=tree.find('w:body',NS)
section=body.find('w:sectPr',NS)
assert section is not None
original_nodes=[n for n in body if n.tag in [q('p'),q('tbl')]]

def text(node):return ''.join(node.itertext()) if node.tag==q('t') else ''.join(t.text or '' for t in node.findall('.//w:t',NS))
def style(node):
    el=node.find('w:pPr/w:pStyle',NS)
    return el.get(q('val')) if el is not None else 'Normal'
def key_node(node):
    if node.tag==q('p'):return ('p',style(node),text(node))
    return ('table',tuple(tuple(text(cell) for cell in row.findall('w:tc',NS)) for row in node.findall('w:tr',NS)))
def key_spec(spec):
    if spec[0]=='p':return ('p',spec[1],plain(spec[2]))
    return ('table',tuple(tuple(plain(v) for v in row) for row in spec[1]))
old_keys=[key_node(n) for n in original_nodes]
new_keys=[key_spec(s) for s in specs]
reuse={}
for old_start,new_start,n in difflib.SequenceMatcher(None,old_keys,new_keys,autojunk=False).get_matching_blocks():
    for offset in range(n):reuse[new_start+offset]=original_nodes[old_start+offset]
prototypes={}
for n in body.findall('.//w:p',NS):
    prototypes.setdefault(style(n),n)
assert all(s[1] in prototypes for s in specs if s[0]=='p')

def paragraph(spec):
    _,role,value=spec
    p=ET.Element(q('p'))
    ppr=prototypes[role].find('w:pPr',NS)
    if ppr is not None:p.append(deepcopy(ppr))
    for part in re.split(r'(\*\*.*?\*\*)',value):
        if not part:continue
        bold=part.startswith('**') and part.endswith('**')
        run=ET.SubElement(p,q('r'))
        if bold:
            rpr=ET.SubElement(run,q('rPr'));ET.SubElement(rpr,q('b'))
        t=ET.SubElement(run,q('t'));t.set('{http://www.w3.org/XML/1998/namespace}space','preserve')
        t.text=(part[2:-2] if bold else part).replace('`','')
    return p

new_nodes=[]
for i,spec in enumerate(specs):
    if i in reuse:new_nodes.append(deepcopy(reuse[i]))
    elif spec[0]=='p':new_nodes.append(paragraph(spec))
    else:
        # 表格完全相同时直接复用；同列数内容变更时沿用原表格组件。
        matched=next((n for n in original_nodes if key_node(n)==key_spec(spec)),None)
        if matched is not None:new_nodes.append(deepcopy(matched))
        else:
            template=next(n for n in original_nodes if n.tag==q('tbl'))
            rows=template.findall('w:tr',NS)
            assert all(len(row)==len(rows[0].findall('w:tc',NS)) for row in spec[1]), '表格列数超出既有样式'
            table=deepcopy(template)
            for row in table.findall('w:tr',NS):table.remove(row)
            for row_index,values in enumerate(spec[1]):
                row=deepcopy(rows[0 if row_index==0 else min(1,len(rows)-1)])
                for cell,value in zip(row.findall('w:tc',NS),values):
                    for p in cell.findall('w:p',NS):cell.remove(p)
                    cell.append(paragraph(('p','TableBody','**'+value+'**' if row_index==0 else value)))
                table.append(row)
            new_nodes.append(table)
for child in list(body):
    if child is not section:body.remove(child)
for i,node in enumerate(new_nodes):body.insert(i,node)
expected=[key_spec(s) for s in specs]
actual=[key_node(n) for n in body if n.tag in [q('p'),q('tbl')]]
assert actual==expected,'Word 文本与 Markdown 不一致'
parts['word/document.xml']=ET.tostring(tree,xml_declaration=True,encoding='UTF-8',standalone=True)

with zipfile.ZipFile(STAGED,'w',compression=zipfile.ZIP_DEFLATED) as z:
    for info in infos:z.writestr(info,parts[info.filename])
with zipfile.ZipFile(REF) as a,zipfile.ZipFile(STAGED) as b:
    changed=[name for name in a.namelist() if a.read(name)!=b.read(name)]
assert changed==['word/document.xml'],changed
assert digest(SRC)==source_hash
assert digest(REF)==reference_hash
chapter_count=len([s for s in specs if s[0]=='p' and s[1]=='Heading1'])
assert chapter_count==len(re.findall(r'^## 第.+?章 ',source,re.M))
OUT.parent.mkdir(parents=True,exist_ok=True)
OUT.write_bytes(STAGED.read_bytes())
report=dict(source=str(SRC),source_sha256=source_hash,reference=str(REF),reference_sha256=reference_hash,output=str(OUT),output_sha256=digest(OUT),chapters=chapter_count,reused_blocks=len(reuse),total_blocks=len(specs),changed_package_parts=changed,all_visible_text_matches_source=True)
(TMP/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print('已生成 Word，全文核对一致：'+str(OUT))
