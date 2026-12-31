"""Talk to the assistant helper the way an assistant does. Usage: helper.test.py path/to/braino-mcp"""
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

helper = str(Path(sys.argv[1]).resolve())


def talk(data, *messages, raw=()):
    lines = [json.dumps({'jsonrpc': '2.0', **m}) for m in messages] + list(raw)
    done = subprocess.run([helper], input='\n'.join(lines) + '\n', capture_output=True, text=True, timeout=20,
                          env={**os.environ, 'BRAINO_TEST_DATA_DIR': str(data)}, check=True)
    return [json.loads(line) for line in done.stdout.splitlines()]


def hello(name='claude-code', version='2025-06-18'):
    return {'id': 0, 'method': 'initialize',
            'params': {'protocolVersion': version, 'capabilities': {}, 'clientInfo': {'name': name, 'version': '1'}}}


def call(tool, **arguments):
    return {'id': 1, 'method': 'tools/call', 'params': {'name': tool, 'arguments': arguments}}


def deliveries(data):
    return [json.loads(f.read_text()) for f in sorted((data / 'inbox').glob('[0-9]*.json'))]


with tempfile.TemporaryDirectory() as place:
    data = Path(place) / 'data'

    # Hello, and the version both sides know.
    first, *rest = talk(data, hello(), {'method': 'notifications/initialized'}, {'id': 'x', 'method': 'ping'},
                        {'id': 2, 'method': 'tools/list'}, {'id': 3, 'method': 'server/discover'}, raw=['', 'not json', '[]'])
    assert first['result']['protocolVersion'] == '2025-06-18'
    assert talk(data, hello(version='2099-01-01'))[0]['result']['protocolVersion'] == '2025-11-25'
    assert rest[0] == {'jsonrpc': '2.0', 'id': 'x', 'result': {}}, 'the notification must not be answered'
    assert [t['name'] for t in rest[1]['result']['tools']] == ['add_tasks', 'add_goal', 'see_list']
    assert not any(t['annotations']['destructiveHint'] for t in rest[1]['result']['tools'])
    assert [r['error']['code'] for r in rest[2:]] == [-32601, -32700, -32600]
    assert json.loads((data / 'inbox/hello-Claude.json').read_text()) == {'who': 'Claude', 'hello': True}
    for name, shown in [('codex-mcp-client', 'ChatGPT'), ('cursor-vscode', 'Cursor'), ('My tool', 'My tool'), ('../../evil', '../../evil')]:
        talk(data, hello(name))
        assert any(json.loads(f.read_text())['who'] == shown for f in (data / 'inbox').glob('hello-*.json'))
    assert not list(Path(place).glob('*evil*')), 'a client name must never choose a path'

    # Adding.
    answer = talk(data, hello(), call('add_tasks', goal='Run a 10k', tasks=[
        {'title': '  Buy\nshoes ', 'day': '2031-02-03', 'due': '2031-02-04', 'category': 'Sport', 'note': 'Size 9\nor 10'},
        {'title': 'Stretch', 'day': 'Someday'}]))[1]
    assert not answer['result']['isError'] and 'Added 2 tasks' in answer['result']['content'][0]['text']
    assert deliveries(data)[0] == {'who': 'Claude', 'items': [
        {'title': 'Buy shoes', 'date': '2031-02-03', 'dueDate': '2031-02-04', 'bucket': 'Sport', 'notes': 'Size 9\nor 10', 'of': 'Run a 10k'},
        {'title': 'Stretch', 'plan': 'someday', 'of': 'Run a 10k'}]}
    talk(data, hello(), call('add_goal', title='Learn Spanish', when=str(time.localtime().tm_year + 1), steps=[{'title': 'Find a class'}]))
    assert deliveries(data)[1]['items'] == [
        {'title': 'Learn Spanish', 'goal': True, 'when': str(time.localtime().tm_year + 1), 'steps': [{'title': 'Find a class'}]}]
    year = time.localtime().tm_year
    quarter = f'{time.localtime().tm_year}-Q{(time.localtime().tm_mon - 1) // 3 + 1}'
    talk(data, hello(), call('add_goal', title='Rest'))
    assert deliveries(data)[2]['items'][0]['when'] == quarter

    # What it refuses, without leaving anything behind.
    for bad in [call('add_tasks', tasks=[]), call('add_tasks', tasks=[{'title': ' '}]), call('add_tasks', tasks=[{'title': 'x', 'day': 'soon'}]),
                call('add_tasks', tasks=[{'title': 'x', 'day': '2031-02-31'}]), call('add_tasks', tasks=[{'title': 'x'}] * 51),
                call('add_goal', title='x', when='2001-Q1'), call('add_goal', title='x', when=f'{year + 2}-Q1'), call('add_goal', title='x', when='spring'), call('delete_tasks')]:
        assert talk(data, hello(), bad)[1]['result']['isError'], bad
    assert len(deliveries(data)) == 3

    # The list stays private until the person says otherwise.
    (data / 'tasks.json').write_text(json.dumps([
        {'id': '6F9619FF-8B86-4D01-B42D-00CF4FC964FF', 'title': 'Secret', 'notes': '', 'today': False, 'completed': False, 'created': 0, 'goal': 'g'},
        {'id': '6F9619FF-8B86-4D01-B42D-00CF4FC964FE', 'title': 'Old', 'notes': '', 'today': False, 'completed': True, 'created': 0}]))
    (data / 'goals.json').write_text(json.dumps([{'id': 'g', 'title': 'Run a 10k', 'when': '2090-Q1'}]))
    shy = talk(data, hello(), call('see_list'))[1]['result']
    assert shy['isError'] and 'Secret' not in json.dumps(shy)
    (data / 'setup.json').write_text(json.dumps({'seen': True}))
    seen = json.loads(talk(data, hello(), call('see_list'))[1]['result']['content'][0]['text'])
    assert seen['tasks'] == [{'title': 'Secret', 'goal': 'Run a 10k'}] and seen['goals'] == [{'title': 'Run a 10k', 'when': '2090-Q1'}]
print('Assistant helper checks passed: hello, adding, refusing and privacy.')
