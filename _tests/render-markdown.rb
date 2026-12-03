# Uses the same parser versions as GitHub Pages. Receives Markdown on stdin.
require 'json'
require 'yaml'
gem 'kramdown', '2.4.0'
gem 'kramdown-parser-gfm', '1.1.0'
require 'kramdown'
require 'kramdown-parser-gfm'
config = YAML.load_file(File.expand_path('../_config.yml', __dir__))
options = config.fetch('kramdown').transform_keys(&:to_sym)
STDOUT.write(Kramdown::Document.new(STDIN.read, **options).to_html)
