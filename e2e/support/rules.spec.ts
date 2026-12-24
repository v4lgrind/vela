import { expect, test } from './fixtures';
import { layoutProblems } from './tidy';

/** The rules themselves: each defect must be seen, and a clean page must stay clean. */
const button = (style: string, extra = '') => `<button style="width:48px;height:48px;${style}">Go</button>${extra}`;
const CASES: [string, string, RegExp | null][] = [
  ['a clean page', button(''), null],
  ['too small', button('width:24px;height:24px'), /too small for a finger \(\d+ x 24 px\)/],
  ['small, with a bigger touch area', '<style>button{position:relative}button::after{content:"";position:absolute;inset:-12px}</style><div style="padding:30px">'
    + '<button style="width:24px;height:24px;border:0;padding:0">x</button></div>', null],
  ['under a bar', button('', '<div style="position:fixed;inset:0;background:red">Bar</div>'), /covered by <div> "Bar"/],
  ['past the edge', button('position:absolute;left:340px'), /goes off the screen/],
  ['in a row that scrolls', `<div style="overflow-x:auto;display:flex;width:300px">${button('flex:none;margin-left:500px')}</div>`, null],
  ['cut by its row', `<div style="overflow-x:auto;display:flex;width:300px">${button('flex:none;margin-left:280px')}</div>`, /cut by the edge of its row/],
  ['in a row that runs to the edge of the screen', `<div style="overflow-x:auto;display:flex">${button('flex:none;margin-left:340px')}</div>`, null],
  ['text past the edge', '<p style="width:600px;margin:0">Too long</p>', /"Too long" goes off the screen/],
  ['text cut in a button', button('overflow:hidden;text-overflow:ellipsis;white-space:nowrap').replace('Go', 'Much too long'), /has its text cut/],
  ['invisible but active', button('opacity:0'), /invisible but reacts to a tap/],
];

for (const [name, body, problem] of CASES) {
  test(`layout rules: ${name}`, async ({ page }) => {
    await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0">${body}</body>`);
    const found = (await layoutProblems(page, true)).join('\n');
    if (problem) expect(found).toMatch(problem);
    else expect(found).toBe('');
  });
}
