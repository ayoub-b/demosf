// What this machine can carry. A phone gets smaller pictures and builds its picture more slowly. Should a start end in a crash
// (a phone closes a page that asks for too much), the next one asks for less, and the third failure stops and says so instead of going round in circles.
export const PHONE = matchMedia('(pointer:coarse)').matches;
const KEY = 'casa.start', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, write = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* private window */ } };
const was = read(), fresh = was.n && Date.now() - was.t < 9e5;
/** How many starts in a row did not work out, and where the last one ended. */
export const falls = fresh ? was.n : 0, fell = fresh ? was.at : '';
/** 0: as the machine allows; 1: after one failed start; 2: after two. */
export const THRIFT = Math.min(2, falls);
/** Notes how far this start has come. */
export const mark = at => write({ n: falls + 1, at, t: Date.now() });
/** The start worked. */
let good = false; export const landed = () => { good = true; write(null); };
/** The page is left on purpose: this start does not count. A crash never says goodbye. */
export const left = () => write(!good && falls ? { n: falls, at: fell, t: Date.now() } : null);
/** Forget the failures and begin once more. */
export const retry = () => { write({ n: 2, at: fell, t: Date.now() }); location.reload(); };
