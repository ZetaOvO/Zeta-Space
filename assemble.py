"""Assemble a fresh local source tree from a user-supplied Git checkout."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile
from io import BytesIO
import argparse, json, shutil, subprocess

HERE = Path(__file__).resolve().parent
BASE = 'd47397f6faeaddf8b5f72ba0d086303c58b0e170'


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def materialize(source, output):
    require(not output.exists(), 'Choose a new, empty destination path')
    require(not output.is_relative_to(source) and not output.is_relative_to(HERE),
            'Keep the generated game outside both source repositories')
    data = subprocess.check_output(['git', '--no-lazy-fetch', '-C', str(source), 'archive', '--format=zip', BASE])
    edits = json.loads((HERE / 'changes.json').read_text(encoding='utf8'))
    replacements = {}
    with ZipFile(BytesIO(data)) as archive:
        for name, change in edits.items():
            text = archive.read(name).decode('utf8').replace('\r\n', '\n')
            require(sha256(text.encode()).hexdigest() == change['before'], 'Wrong baseline ' + name)
            last = len(text)
            for pos, count, insert in reversed(change['edits']):
                require(0 <= pos <= pos + count <= last, 'Invalid edit ' + name)
                text = text[:pos] + insert + text[pos + count:]
                last = pos
            require(sha256(text.encode()).hexdigest() == change['after'], 'Invalid result ' + name)
            replacements[name] = text.encode()
        output.mkdir(parents=True)
        for entry in archive.infolist():
            name = entry.filename
            if entry.is_dir() or name.startswith('.github/') or name == 'tools/night-deliver.ps1':
                continue
            dst = (output / name).resolve()
            require(dst.is_relative_to(output) and '.git' not in dst.parts, 'Invalid path')
            dst.parent.mkdir(exist_ok=True, parents=True)
            content = replacements[name] if name in replacements else archive.read(entry)
            if name.endswith('.cmd'):
                content = content.replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')
            with dst.open('xb') as f:
                f.write(content)
    for item in (HERE / 'overlay').rglob('*'):
        if item.is_file():
            dst = output / item.relative_to(HERE / 'overlay')
            require(not dst.exists(), 'Unexpected existing file ' + str(dst))
            shutil.copyfile(item, dst)
    (output / 'README.md').rename(output / 'README.upstream.md')
    for name in ['README.md', 'DLSS5使用说明.md', 'ADAPTATION.md', 'SCOPE.md']:
        shutil.copyfile(HERE / name, output / name)
    shutil.copytree(HERE / 'notices', output / 'licenses' / 'Zeta')
    print('Zeta Space source ready at', output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help='Local wjm-space Git repository')
    parser.add_argument('output', type=Path, help='New path outside both repositories')
    args = parser.parse_args()
    materialize(args.source.resolve(strict=True), args.output.resolve())
