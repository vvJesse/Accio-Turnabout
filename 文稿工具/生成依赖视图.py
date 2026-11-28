"""从本目录节点数据和同级概略稿重建 HTML，同时验证依赖与原文定位。"""
from pathlib import Path
import argparse
import hashlib
import json
import re

parser = argparse.ArgumentParser(description='从本地节点和文稿构建可查看原文的依赖视图。')
parser.add_argument('nodes', type=Path, help='节点 JSON 文件')
parser.add_argument('manuscript', type=Path, help='供核对的本地 Markdown')
parser.add_argument('output', type=Path, help='输出 HTML 路径')
args = parser.parse_args()
if args.output.resolve() in (args.nodes.resolve(), args.manuscript.resolve()):
    parser.error('输出路径须与输入文件分别指定')
data = json.loads(args.nodes.read_text())
manuscript = args.manuscript
lines = manuscript.read_text().splitlines()
chapters = []
for i, line in enumerate(lines):
    match = re.match(r'^## 第.+?章 (.+)', line)
    if match:
        chapters.append(dict(n=len(chapters) + 1, title=match[1], start=i, end=len(lines)))
for left, right in zip(chapters, chapters[1:]):
    left['end'] = right['start']
by_chapter = {c['n']: c for c in chapters}
nodes = {n['id']: n for n in data['nodes']}
assert len(nodes) == len(data['nodes']), '节点 ID 重复'

def check_dag(node_id, path=()):
    assert node_id not in path, ('循环依赖', path, node_id)
    for premise in nodes[node_id]['premises']:
        assert premise['id'] in nodes, ('缺少前提', node_id, premise['id'])
        check_dag(premise['id'], path + (node_id,))

for node in data['nodes']:
    check_dag(node['id'])
    for source in node['sources']:
        chapter = by_chapter[source['chapter']]
        hits = [i for i in range(chapter['start'], chapter['end']) if lines[i] == source['anchor']]
        assert len(hits) == 1, ('原文锚点缺失或不唯一', node['id'], source['chapter'], source['anchor'])
        p = hits[0]
        source.update(line=p+1, chapterTitle=chapter['title'])
        source['scene'] = next(lines[i][4:] for i in range(p, chapter['start'], -1) if lines[i].startswith('### '))
        source['topic'] = next((lines[i][5:] for i in range(p, chapter['start'], -1) if lines[i].startswith('#### ')), '')
        if lines[p].startswith('#### '):
            lo = p + 1
            end = next((i for i in range(lo, chapter['end']) if lines[i].startswith(('#### ', '### '))), chapter['end'])
        else:
            lo, end = max(chapter['start'] + 1, p - 2), min(chapter['end'], p + 9)
        source['excerpt'] = '\n'.join(lines[lo:end])[:2700]

data['chapters'] = [dict(n=c['n'], title=c['title']) for c in chapters]
data['sourceHash'] = hashlib.sha256(manuscript.read_bytes()).hexdigest()
payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
template = Path(__file__).with_name('视图.html.in').read_text()
assert template.count('__DATA__') == 1, '模板数据占位符错误'
args.output.write_text(template.replace('__DATA__', payload))
print(f"已生成：{len(nodes)} 个节点，{len(data['scenes'])} 个场景，{len(chapters)} 章；依赖与原文锚点核对完成。")
