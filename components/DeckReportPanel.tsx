import React from 'react';
import { STATS, WAYS, type DeckReport, type Side } from '../services/deckTester.ts';

const arrows = (line: Side[]) => line.map(s => (s === 'leftChoice' ? '⇦' : '⇨')).join('');
const percent = (n: number) => (Number.isNaN(n) ? '—' : `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`);
const WAY_NAMES = { L: 'all left', R: 'all right', LR: 'left, right…', RL: 'right, left…' };

/** What the Analyze button found: how each kind of player fares, then what to fix. */
const DeckReportPanel: React.FC<{ report: DeckReport; onDismiss: () => void }> = ({ report, onDismiss }) => {
  const standard = report.perDifficulty[1];
  const decisions = standard.cards.filter(c => c.kind !== 'unseen');
  const depends = decisions.filter(c => c.kind === 'depends').length;
  return (
    <div className="mb-4 bg-black/30 border border-cyan-500/30 rounded-lg p-4 text-sm">
      <div className="flex justify-between items-center mb-2">
        <h4 className="font-bold text-cyan-300">⚖ Deck Analysis</h4>
        <button onClick={onDismiss} className="text-gray-500 hover:text-white text-xs">dismiss</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left mb-3">
          <thead>
            <tr className="text-gray-500 text-xs uppercase tracking-wider">
              <th className="pb-1">Difficulty</th><th>Winnable</th><th>Losable</th><th>Random player wins</th><th>Careful player wins</th><th>Wins by one habit</th><th>Shortest win</th>
            </tr>
          </thead>
          <tbody>
            {report.perDifficulty.map(d => (
              <tr key={d.difficulty} className="border-t border-gray-800">
                <td className="py-1 capitalize">{d.difficulty}</td>
                <td className={d.winnable === 'yes' ? 'text-green-400' : 'text-red-400 font-bold'}>{d.winnable}</td>
                <td className={d.losable === 'yes' ? 'text-green-400' : 'text-yellow-400 font-bold'}>{d.losable}</td>
                <td>{percent(d.coin)}</td>
                <td>{percent(d.careful)}</td>
                <td className="text-gray-400">{d.complete ? WAYS.filter(w => d.ways[w]).map(w => WAY_NAMES[w]).join('; ') || 'none' : '—'}</td>
                <td className="text-gray-400 max-w-[180px] truncate" title={d.winningLine && arrows(d.winningLine)}>
                  {d.winningLine ? `${arrows(d.winningLine)} (${d.winningLine.length})` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {standard.complete && (
        <p className="text-gray-300 mb-2">
          At standard, the best answer depends on the bars on {depends} of {decisions.length} cards. Random players lose by:{' '}
          {STATS.map(s => `${s} empty ${percent(standard.deaths[s][0])}, full ${percent(standard.deaths[s][1])}`).join('; ')}.
        </p>
      )}
      <ul className="space-y-1 list-disc pl-5">
        {report.fails.map(f => <li key={f} className="text-red-400">Must fix: {f}</li>)}
        {report.warnings.map(w => <li key={w} className="text-gray-300">{w}</li>)}
        {report.fails.length + report.warnings.length === 0 && (
          <li className="text-green-400">No problems found by the numbers. Now play it: only a person can tell whether the choices feel worth making.</li>
        )}
      </ul>
    </div>
  );
};

export default DeckReportPanel;
