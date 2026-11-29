"""Export the currently selected scene using only the Python standard library."""
from io import BytesIO
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED

NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
ET.register_namespace('w', NS)
def w(tag):
    return '{'+NS+'}'+tag

def entries(scene, notes, settings):
    for index, cue in enumerate(scene['cues']):
        kind = cue['kind']
        label = {'animation':'动画字幕','title':'时间地点','action':'场景动作', 'thought':cue['speaker']+' · 心声',
                 'record':cue.get('heading') or '画面文字', 'speech':cue['speaker'], 'reading':' · '.join(filter(None,('阅读',cue['speaker']))), 'choice':'关键判断'}.get(kind,kind)
        text = cue['text']
        if kind=='thought':
            text='（'+text.strip().removeprefix('（').removesuffix('）')+'）'
        runs=cue.get('exportRuns')
        if runs is not None:
            if not isinstance(runs,list) or not all(isinstance(r,dict) and isinstance(r.get('text'),str) for r in runs):
                raise ValueError('文字格式有误')
            if kind=='thought':
                runs=[dict(r) for r in runs]
                if runs and runs[0]['text'].startswith(('（','(')):
                    runs[0]['text']=runs[0]['text'][1:]
                if runs and runs[-1]['text'].endswith(('）',')')):
                    runs[-1]['text']=runs[-1]['text'][:-1]
                runs=[{'text':'（'},*runs,{'text':'）'}]
        yield (label, text, runs)
        if settings:
            yield ('播放', settings[index],None)
        if kind=='choice':
            for i,a in enumerate(cue.get('choices',[]),1):
                yield ('选项 '+str(i),a['label'],None)
        if cue.get('sfx'):
            sounds = dict(door='门把与推门声',paper='纸张翻动',tap='轻敲',whistle='汽笛',chime='铃音',message='短信提示音',breath='呼吸声')
            yield ('音效', sounds.get(cue['sfx'],cue['sfx']),None)
    for n in notes:
        if n['scene']==scene['id']:
            yield ('批注 · '+n.get('label','本幕'),n['text'],None)

def export(scene, notes, fmt, settings=None):
    title=scene['title']
    sub=f"第{scene['chapter']}章　{scene['place']}　｜　{scene.get('pov','')}视角"
    if settings is not None and (not isinstance(settings,list) or len(settings)!=len(scene['cues']) or not all(isinstance(item,str) for item in settings)):
        raise ValueError('逐句播放设置与本幕内容不符')
    rows=list(entries(scene,notes,settings))
    dense=len(rows)>=22
    if fmt=='md':
        return ('# '+title+'\n\n'+sub+'\n\n'+'\n\n'.join('**'+label+'**　'+txt.replace('\n','  \n') for label,txt,_ in rows)+'\n').encode()
    doc=ET.Element(w('document')); body=ET.SubElement(doc,w('body'))
    def paragraph(runs,style=None):
        p=ET.SubElement(body,w('p'));pr=ET.SubElement(p,w('pPr'))
        if style:ET.SubElement(pr,w('pStyle'),{w('val'):style})
        ET.SubElement(pr,w('keepLines'))
        ET.SubElement(pr,w('spacing'),{w('after'):'55' if dense else '90',w('line'):'265' if dense else '294',w('lineRule'):'auto'})
        for text,bold,size,color,*highlight in runs:
            r=ET.SubElement(p,w('r'));rp=ET.SubElement(r,w('rPr'));ET.SubElement(rp,w('rFonts'),{w('ascii'):'Songti SC',w('hAnsi'):'Songti SC',w('eastAsia'):'Songti SC'})
            if bold:ET.SubElement(rp,w('b'))
            ET.SubElement(rp,w('color'),{w('val'):color});ET.SubElement(rp,w('sz'),{w('val'):str(size)})
            if highlight and highlight[0]:ET.SubElement(rp,w('highlight'),{w('val'):'yellow'})
            for i,line in enumerate(text.split('\n')):
                if i:ET.SubElement(r,w('br'))
                t=ET.SubElement(r,w('t'));t.set('{http://www.w3.org/XML/1998/namespace}space','preserve');t.text=line
    paragraph([(title,True,38,'161916')],'Title')
    paragraph([(sub,False,20,'505C59')])
    for label,txt,runs in rows:
        words=runs if runs is not None else [{'text':txt}]
        paragraph([(label+'　',True,21,'334F49')]+[
            (r['text'],r.get('bold'),22 if dense else 23,'222723',r.get('highlight')) for r in words
        ])
    sect=ET.SubElement(body,w('sectPr'))
    ET.SubElement(sect,w('pgSz'),{w('w'):'11906',w('h'):'16838'})
    ET.SubElement(sect,w('pgMar'),{w(k):v for k,v in dict(top='950' if dense else '1080',bottom='950' if dense else '1080',left='1180',right='1180').items()})
    types='http://schemas.openxmlformats.org/package/2006/content-types'
    rels='http://schemas.openxmlformats.org/package/2006/relationships'
    docs='http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
    ct='application/vnd.openxmlformats-officedocument.wordprocessingml.'
    buf=BytesIO()
    with ZipFile(buf,'w',ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml',f'<Types xmlns="{types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="{ct}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="{ct}styles+xml"/></Types>')
        z.writestr('_rels/.rels',f'<Relationships xmlns="{rels}"><Relationship Id="rId1" Type="{docs}officeDocument" Target="word/document.xml"/></Relationships>')
        z.writestr('word/_rels/document.xml.rels',f'<Relationships xmlns="{rels}"><Relationship Id="rId1" Type="{docs}styles" Target="styles.xml"/></Relationships>')
        z.writestr('word/styles.xml',f'<w:styles xmlns:w="{NS}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/></w:style></w:styles>')
        z.writestr('word/document.xml',ET.tostring(doc,encoding='utf-8',xml_declaration=True))
    return buf.getvalue()
