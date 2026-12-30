import { createPlayer } from './player.mjs?v=1';

export const DAY = {
  plays: 'day', seconds: 20, steps: 4,
  words: { en: { play: 'Play the day', stop: 'Stop the day', next: 'Next time of day' }, ja: { play: '一日を再生', stop: '停止', next: '次の時間帯' } },
};
export const createEarthDay = ({ globe, clock, ...rest }) => createPlayer({ ...DAY, reading: clock, set: u => globe.setDay(24 * u), ...rest });
