import argparse
import json
import pathlib
import re
from html.parser import HTMLParser


class Rows(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.row_stack = []
        self.cell_stack = []

    def handle_starttag(self, tag, attributes):
        if tag == 'tr':
            self.row_stack.append([])
        if tag in ['td', 'th'] and self.row_stack:
            cell = {'text': '', 'attributes': dict(attributes), 'children': []}
            self.cell_stack.append((cell, self.row_stack[-1]))

    def handle_data(self, data):
        for cell, row in self.cell_stack:
            cell['text'] += data

    def handle_endtag(self, tag):
        if tag in ['td', 'th'] and self.cell_stack:
            cell, row = self.cell_stack.pop()
            cell['text'] = re.sub(r'\s+', ' ', cell['text']).strip()
            row.append(cell)
            if self.cell_stack:
                self.cell_stack[-1][0]['children'].append(cell)
        if tag == 'tr' and self.row_stack:
            self.rows.append(self.row_stack.pop())


def medal(cell):
    attributes = cell['attributes']
    style = attributes.get('style', '').lower().replace(' ', '')
    style += ';background:' + attributes.get('bgcolor', '').lower()
    colours = [('#ffd700', 'gold'), ('#c0c0c0', 'silver'),
               ('#d9d9d9', 'silver'), ('#e9dac6', 'bronze')]
    for colour, name in colours:
        if any(property + colour in style for property in ['background:', 'background-color:', 'color:']):
            return name
    if 'color:#a52a2a' in style:
        return 'bronze'


def appearances(source, url):
    parser = Rows()
    parser.feed(source)
    records = []
    for cells in parser.rows:
        row = [cell['text'] for cell in cells]
        if len(row) == 21 and re.fullmatch(r'\d{1,2}\.', row[0]) and re.search(r'\d{4}', row[5]):
            year = int(re.search(r'\d{4}', row[5])[0])
            team, board, team_cell, individual_cell = row[9], row[12], cells[11], cells[13]
        elif len(row) == 16 and re.fullmatch(r'\d{4}', row[0]):
            year = int(row[0])
            team, board, team_cell, individual_cell = row[4], row[2], cells[14], cells[15]
        else:
            continue
        if not re.fullmatch(r'[A-Z]{3}(?:[0-9]|[ABC])?', team):
            continue
        medals = []
        team_medal = medal(team_cell)
        if team_medal:
            medals.append('Team ' + team_medal)
        counts = {}
        for cell in individual_cell['children'] or [individual_cell]:
            individual_medal = medal(cell)
            if individual_medal:
                counts[individual_medal] = counts.get(individual_medal, 0) + 1
        for name, count in counts.items():
            medals.append('Individual ' + name + (' ×' + str(count) if count > 1 else ''))
        text = team
        if board:
            text += ' · ' + ('Reserve' if board == 'res.' else 'Board ' + board)
        if medals:
            text += ' · ' + ', '.join(medals)
        records.append({'year': year, 'text': text, 'sources': [url]})
    return sorted(records, key=lambda record: record['year'])


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument('evidence', type=pathlib.Path)
    args = cli.parse_args()
    target = pathlib.Path(__file__).resolve().parents[1] / 'dist/player-bios-data.js'
    prefix, raw = target.read_text().split('export const PLAYER_BIOS = ', 1)
    data = json.loads(raw.rstrip().removesuffix(';'))
    for locales in data['players'].values():
        for record in locales.values():
            urls = {url for entry in record.get('olympiads', []) for url in entry['sources']
                    if re.fullmatch(r'https?://www.olimpbase.org/players/\w+\.html', url)}
            if len(urls) > 1:
                raise ValueError('Multiple OlimpBase records')
            if urls:
                url = urls.pop()
                source = args.evidence / ('olimpbase-' + url.rsplit('/', 1)[1])
                record['olympiads'] = appearances(source.read_text(), url)
    target.write_text(prefix + 'export const PLAYER_BIOS = ' +
                      json.dumps(data, ensure_ascii=False, indent=2) + ';\n')


if __name__ == '__main__':
    main()
