import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const git = (...args) => execFileSync('git', args);
const sha = git('rev-parse', 'HEAD').toString().trim();
const { id, name, description, version, client } = JSON.parse(git('show', sha + ':addon.json'));
const integrity =
  'sha256-' +
  createHash('sha256')
    .update(git('show', sha + ':' + client.entry))
    .digest('hex');
console.log(
  JSON.stringify(
    {
      format: 'grid-module-registry',
      version: 1,
      modules: [
        {
          id,
          name,
          version,
          description,
          category: 'Games & Entertainment',
          tags: ['dice', 'tabletop', 'RPG'],
          repository: 'https://github.com/TheCuriousNerd/grid-dice-tray/tree/' + sha,
          integrity,
        },
      ],
    },
    null,
    2,
  ),
);
