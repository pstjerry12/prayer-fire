import { translate } from "@/lib/i18n/messages";
import type { Lang } from "@/lib/i18n/languages";
import { RESET_MINUTES } from "@/lib/passwordReset";

/** The email with the code, in the person's language. */
export function resetEmail(lang: Lang, code: string): { subject: string; text: string; html: string } {
  const hello = translate(lang, "resetEmail.intro");
  const until = translate(lang, "resetEmail.valid", { n: RESET_MINUTES });
  const safe = translate(lang, "resetEmail.notYou");
  return {
    subject: translate(lang, "resetEmail.subject", { code }),
    text: `${hello}\n\n${code}\n\n${until}\n\n${safe}\n\nPrayer Fire`,
    html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#1a2433;line-height:1.5">
<p style="font-size:20px;font-weight:bold;color:#0b2545;margin:0 0 16px">Prayer Fire</p>
<p style="font-size:16px;margin:0 0 16px">${hello}</p>
<p style="font-size:34px;font-weight:bold;letter-spacing:8px;text-align:center;background:#f6f1e7;border-radius:12px;padding:16px;margin:0 0 16px">${code}</p>
<p style="font-size:15px;margin:0 0 16px">${until}</p>
<p style="font-size:13px;color:#5a6472;margin:0">${safe}</p>
</div>`,
  };
}
