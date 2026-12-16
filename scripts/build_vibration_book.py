from pathlib import Path
import hashlib,re,json
root=Path(__file__).resolve().parents[1]
story=root/'stories'/'bridges'/'BRG-0002'
site=root/'site'
data={}
meta=json.loads((story/'meta.json').read_text())
payload=json.loads((site/'data'/'universe.json').read_text(encoding='utf-8'))
registry={item['id']: item for item in payload['stories']}
def linked_title(story_id,lang):
    entry=registry[story_id]
    return entry.get('localized',{}).get(lang,{}).get('title') or entry['title']


editorial=json.loads((root/"universe"/"editorial-echoes.json").read_text(encoding="utf-8"))

policy=json.loads((root/'config'/'language-policy.json').read_text(encoding='utf-8'))
for lang in policy['active_reader_languages']:
  source=(story/'content'/(lang+'.md')).read_text().strip()
  title, body=source.split('\n',1)
  blocks=re.split(r'\n\s*\n',body.strip())
  pages=[]; page=[]; count=0
  for b in blocks:
    n=len(b.split())
    if page and count+n>175:
      pages.append(page);page=[];count=0
    page.append(b);count+=n
  if page: pages.append(page)
  assert [b for p in pages for b in p]==blocks
  ui={**json.loads((root/'locales'/'en.json').read_text()),**json.loads((root/'locales'/(lang+'.json')).read_text())}
  data[lang]={'authors':registry['BRG-0002'].get('authors',[]),'status':meta['translations'][lang]['status'],'source_sha256':hashlib.sha256(source.encode()).hexdigest(),
   'title':title.lstrip('# '),'pages':pages,
   'sourcePath':registry['BRG-0002']['content_source_paths'].get(lang),
   'sourceRevision':payload.get('build_version'),
   'choiceUi':{key:ui[key] for key in ('confirm_choice','cancel','choice_recorded','confirm_observer_choice')},
   'choices':[{'key':c['key'],'canonicalLabel':c['labels']['en'],'label':c['labels'].get(lang,c['labels']['en']),'effects':c['effects'],'target':c['branch']['target'],'title':c['branch']['heading'].get(lang,c['branch']['heading']['en']),'outcome':c['branch']['outcome'].get(lang,c['branch']['outcome']['en']),'cta':c['branch']['cta'].get(lang,c['branch']['cta']['en'])} for c in meta['observer_choices']],
   'links':[{'target':l['target'],'label':linked_title(l['target'],lang),'type':l['type'],'note':meta['localized'][lang].get('link_notes',{}).get(l['target'],l['note'])} for l in meta['links']],
   'incoming':[{'target':node['id'],'label':linked_title(node['id'],lang)}
               for node in registry.values() if node['id']!='BRG-0002'
               and node['id'] not in {link['target'] for link in meta['links']}
               and any(link.get('target')=='BRG-0002' for link in node.get('links',[]))],
   'projects':[{'name':j['name'],'url':j['github_url'],'description':j['description'].get(lang,j['description']['en'])} for j in meta['projects']],
   'editorial_echoes':[{'target':e['target'],'title':linked_title(e['target'],lang),'note':e['text'][lang]} for e in editorial['edges'] if e['source']=='BRG-0002' and lang in e['text']],
   'notes':[(meta['choice_epistemic_layers']['labels'].get(lang,meta['choice_epistemic_layers']['labels']['en'])[k],v.get(lang,v['en'])) for k,v in meta['choice_epistemic_layers']['notes'].items()],
   'sources':meta['choice_epistemic_layers']['sources']}
template=(root/'web'/'first-vibration-book.html').read_text()
(site/'first-vibration-book.html').write_text(template.replace('BOOK_DATA',json.dumps(data,ensure_ascii=False).replace('<','\\u003c')))
print({l: len(d['pages']) for l,d in data.items()})
