// Reads facts about the project that give better first answers than fixed values.
import { spawnSync } from 'node:child_process';

function git(project, args) {
  const result = spawnSync('git', args, { cwd: project, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : '';
}

export function findHost(project) {
  const url = git(project, ['remote', 'get-url', 'origin']);
  const host = /^(?:[a-z+]+:\/\/)?(?:[^@/]*@)?([^:/]+)/i.exec(url)?.[1] ?? '';
  if (/github/i.test(host)) return 'github';
  return /gitlab/i.test(host) ? 'gitlab' : 'none';
}

export function findProductionBranch(project) {
  const refs = git(project, ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes/origin']).split('\n');
  const names = new Set(refs.map(ref => ref.replace(/^refs\/(heads|remotes\/origin)\//, '')));
  for (const name of ['main', 'master']) if (names.has(name)) return name;
  const remote = git(project, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']).replace(/^origin\//, '');
  return remote || git(project, ['symbolic-ref', '--short', 'HEAD']) || null;
}
