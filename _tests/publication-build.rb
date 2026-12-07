# Exercise the actual Jekyll 3.10 renderer used by GitHub Pages, in a disposable site.
require 'fileutils'
require 'tmpdir'
root = File.expand_path('..', __dir__)
tools = File.expand_path('..', root)
Dir.glob(File.join(tools, 'gems/gems/*/lib')).each do |path|
  next if path.include?('kramdown-2.6')
  $LOAD_PATH.unshift(path)
end
require 'jekyll'
def check(value, label)
  raise label unless value
  puts "PASS #{label}"
end
Dir.mktmpdir('publication-') do |temp|
  source=File.join(temp,'source'); dest=File.join(temp,'output')
  FileUtils.mkdir_p(source)
  %w[_config.yml _includes _layouts index.md _posts].each { |p| FileUtils.cp_r(File.join(root,p),source) }
  # Primer's default wrapper is unchanged; the local post override is the code under test.
  File.write(File.join(source,'_layouts/default.html'),'<main>{{ content }}</main>')
  posts=File.join(source,'_posts')
  fixtures={'z'=>'2026-12-07', 'a'=>'2026-12-07', 'early'=>'2026-12-07 10:15 +0800', 'later'=>'2026-12-07 10:16 +0800', 'utc'=>'2026-12-07T02:17:00Z'}
  fixtures.each { |slug,date| File.write(File.join(posts,"2026-12-07-qa-#{slug}.md"),"---\ntitle: QA-#{slug}\ndate: #{date}\n---\n\nBODY-#{slug}\n") }
  File.write(File.join(source,'archive.html'),"---\nlayout: default\npermalink: /archive.html\n---\n{% for post in site.posts %}{{ post.path }}|{% include publication-time.html date=post.date %}{% endfor %}")
  config=Jekyll.configuration({'source'=>source,'destination'=>dest,'safe'=>true,'plugins'=>[],'time'=>'2027-01-01'})
  site=Jekyll::Site.new(config); site.process
  home=File.read(File.join(dest,'index.html')); archive=File.read(File.join(dest,'archive.html'))
  qa=site.site_payload['site']['posts'].select { |p| p.data['title'].start_with?('QA-') }
  check(qa.map { |p| p.data['title'] } == %w[QA-utc QA-later QA-early QA-z QA-a], 'native Jekyll sort: actual time descending and original tie order')
  check(qa.map { |p| home.index(p.data['title']) } == qa.map { |p| home.index(p.data['title']) }.sort, 'home order matches Jekyll')
  check(qa.map { |p| archive.index(p.path) } == qa.map { |p| archive.index(p.path) }.sort, 'archive and home use the same site.posts order')
  qa.each do |p|
    html=File.read(p.destination(dest))
    expected={'QA-utc'=>'2026-12-07 10:17','QA-later'=>'2026-12-07 10:16','QA-early'=>'2026-12-07 10:15','QA-z'=>'2026-12-07 00:00','QA-a'=>'2026-12-07 00:00'}[p.data['title']]
    check(html.include?(">#{expected}</time>") && home.include?(">#{expected}</time>") && archive.include?(">#{expected}</time>"), "minute display in Beijing on all pages: #{p.data['title']}")
    check(html.include?("BODY-#{p.data['title'].delete_prefix('QA-')}"),'article content retained')
  end
end
