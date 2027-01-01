/**
 * 서로 기대지 않는 시험을 동시에 JOBS개씩 돌린다. 코어가 적은 곳에서 한꺼번에 돌리면 화면이 늦게 그려져 엉뚱하게 실패한다.
 * ONLY=<이름 일부>로 골라 돌릴 수 있다. 실패한 이름이 있으면 종료 코드가 1이다.
 */
export async function runChecks({ browser, checks, open, errors, shots }) {
  const queue = Object.entries(checks).filter(([name]) => !process.env.ONLY || name.includes(process.env.ONLY));
  let failed = 0;
  const worker = async () => {
    for (let next; (next = queue.shift()); ) {
      const [name, run] = next;
      const page = await open(name);
      try {
        await run(page);
        console.log("ok  ", name);
      } catch (e) {
        failed++;
        console.log("FAIL", name, "\n    ", e.message.split("\n").slice(0, 8).join("\n     "));
        if (shots) await page.screenshot({ path: `${shots}/실패-${failed}.png` });
      }
      await page.context().close();
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.JOBS) || 4 }, worker));
  await browser.close();
  if (errors.length) console.log("FAIL 콘솔 오류:", [...new Set(errors)].join("\n"));
  process.exit(failed || errors.length ? 1 : 0);
}
