import * as vscode from 'vscode';
import { execSync } from 'child_process';

function getGitRemote(): string | null {
  try {
    return execSync('git config --get remote.origin.url', { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

function parseRemote(remote: string): string | null {
  if (!remote) return null;

  let m;
  if ((m = remote.match(/^git@[^:]+:(.+?)(\.git)?$/))) return m[1];
  if ((m = remote.match(/^https?:\/\/[^/]+\/(.+?)(\.git)?$/))) return m[1];
  if ((m = remote.match(/^ssh:\/\/git@[^/]+\/(.+?)(\.git)?$/))) return m[1];

  return null;
}

function parseGithub(text: string): string | null {
  const base = 'https://github.com';

  let m;
  if ((m = text.match(/([\w.-]+)\/([\w.-]+)#(\d+)/)))
    return `${base}/${m[1]}/${m[2]}/issues/${m[3]}`;

  if ((m = text.match(/^#(\d+)$/))) {
    const remote = getGitRemote();
    const repo = remote && parseRemote(remote);
    return repo ? `${base}/${repo}/issues/${m[1]}` : null;
  }

  if ((m = text.match(/([\w.-]+)\/([\w.-]+)@(.+)/)))
    return `${base}/${m[1]}/${m[2]}/tree/${m[3]}`;

  if ((m = text.match(/([\w.-]+)\/([\w.-]+)/)))
    return `${base}/${m[1]}/${m[2]}`;

  return null;
}

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand('githubRef.open', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;

		const selection = editor.selection;
		const range = selection.isEmpty
			? editor.document.getWordRangeAtPosition(
				selection.active,
				/[\w.-]+\/[\w.-]+(?:[@#][^\s]+)?/
			)
			: selection;

		const text = range
			? editor.document.getText(range)
			: '';

		const url = parseGithub(text);
      if (url) {
        vscode.env.openExternal(vscode.Uri.parse(url));
      } else {
        vscode.window.showWarningMessage('No GitHub reference found');
      }
    })
  );
}
