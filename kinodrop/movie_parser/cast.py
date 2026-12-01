"""Extract original cast credits, excluding dubbing and unrelated person links."""
from html.parser import HTMLParser
import re


class Node:
    def __init__(self, tag='', attrs=(), parent=None):
        self.tag, self.attrs, self.parent = tag, dict(attrs), parent
        self.children = []

    def text(self):
        return ' '.join(child.text() if isinstance(child, Node) else child for child in self.children).strip()

    def walk(self):
        yield self
        for child in self.children:
            if isinstance(child, Node):
                yield from child.walk()


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = self.current = Node()

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.current)
        self.current.children.append(node)
        if tag not in {'img', 'br', 'hr', 'input', 'meta', 'link', 'source', 'wbr', 'area', 'base', 'embed'}:
            self.current = node

    def handle_endtag(self, tag):
        node = self.current
        while node.parent:
            if node.tag == tag:
                self.current = node.parent
                break
            node = node.parent

    def handle_data(self, data):
        self.current.children.append(data)


def parse_cast_html(source, limit=15):
    tree = Tree()
    tree.feed(source)
    nodes = list(tree.root.walk())
    scopes = [node for node in nodes if node.attrs.get('id', '').lower() == 'actorlist' or 'actorList' in node.attrs.get('class', '').split()]
    for heading in nodes:
        if heading.tag not in {'h2', 'h3', 'h4', 'h5'} or heading.text().casefold().replace('ё', 'е') not in {'актеры', 'в главных ролях', 'актерский состав'}:
            continue
        # Modern headings can be wrapped in a link and a header div. Ascend
        # only as far as the first following cast block, rather than scanning
        # unrelated links from the entire page as the old fallback did.
        branch, parent = heading, heading.parent
        for _ in range(4):
            if parent is None:
                break
            candidates = []
            for node in parent.children[parent.children.index(branch) + 1:]:
                if not isinstance(node, Node):
                    continue
                if any(child.tag in {'h2', 'h3', 'h4', 'h5'} for child in node.walk()):
                    break
                if any(child.tag == 'a' and '/name/' in child.attrs.get('href', '') for child in node.walk()):
                    candidates.append(node)
            if candidates:
                scopes.extend(candidates)
                break
            branch, parent = parent, parent.parent
    credits, seen, rows = [], set(), set()
    for scope in scopes:
        for link in scope.walk():
            match = re.search(r'/name/(\d+)(?:/|$|\?)', link.attrs.get('href', '')) if link.tag == 'a' else None
            if not match:
                continue
            ancestors, node = [], link.parent
            while node and node is not scope.parent:
                ancestors.append(node)
                node = node.parent
            if any(re.search(r'dub|dubbing|voice|озвуч|дубляж', ' '.join((node.attrs.get('class', ''), node.attrs.get('id', ''), node.attrs.get('data-role', ''))), re.I) for node in ancestors):
                continue
            row = next((node for node in ancestors if node.tag in {'li', 'tr'} or re.search(r'actorInfo|actor-row|person-row', node.attrs.get('class', ''), re.I)), None)
            # One principal person link per credit row; translation credits often
            # share the row but must never become a second actor.
            if row and id(row) in rows:
                continue
            name, person_id = ' '.join(link.text().split()), match[1]
            if not name or person_id in seen:
                continue
            if row:
                rows.add(id(row))
            seen.add(person_id)
            credits.append((name, person_id))
            if len(credits) >= limit:
                return credits
    return credits
