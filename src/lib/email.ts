import type { EmailVerificationPurpose } from '@/models/EmailVerification';

interface SendVerificationEmailParams {
    to: string;
    code: string;
    purpose: EmailVerificationPurpose;
}

export async function sendVerificationCodeEmail({
    to,
    code,
    purpose,
}: SendVerificationEmailParams): Promise<{ ok: true } | { ok: false; error: string }> {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
        console.error('[EMAIL] RESEND_API_KEY is not configured.');
        return {
            ok: false,
            error: '이메일 발송 설정이 아직 완료되지 않았습니다. 관리자에게 문의해 주세요.',
        };
    }

    const from =
        process.env.EMAIL_FROM?.trim() || 'Arts Factory <noreply@artsfactory.co.kr>';

    const isSignup = purpose === 'signup';
    const subject = isSignup
        ? '[Arts Factory] 회원가입 이메일 인증코드 안내'
        : '[Arts Factory] 비밀번호 재설정 인증코드 안내';
    const heading = isSignup ? '이메일 주소 인증' : '비밀번호 재설정';
    const description = isSignup
        ? '아트팩토리 회원가입을 위해 아래 6자리 인증코드를 가입 화면에 입력해 주세요.'
        : '비밀번호 재설정 요청이 접수되었습니다. 아래 6자리 인증코드를 입력해 새 비밀번호를 설정해 주세요.';

    const html = `
<!DOCTYPE html>
<html lang="ko">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background-color:#F7F6F3;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#121212;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F6F3;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#FFFFFF;border-radius:24px;border:1px solid #EAE7E1;overflow:hidden;">
          <tr>
            <td style="padding:32px 32px 20px;border-bottom:1px solid #F1EFEA;text-align:center;">
              <div style="font-size:12px;letter-spacing:0.25em;font-weight:700;color:#9E7C38;margin-bottom:8px;">ARTS FACTORY</div>
              <h1 style="margin:0;font-size:22px;font-weight:700;color:#121212;">${heading}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 24px;font-size:14px;line-height:1.7;color:#4B5563;">${description}</p>
              <div style="background-color:#F7F6F3;border:1px solid #E5DFD5;border-radius:16px;padding:24px;text-align:center;margin-bottom:24px;">
                <div style="font-size:11px;font-weight:700;color:#6B7280;letter-spacing:0.15em;margin-bottom:8px;">인증코드 (10분 유효)</div>
                <div style="font-size:34px;font-weight:800;letter-spacing:0.3em;color:#121212;font-variant-numeric:tabular-nums;">${code}</div>
              </div>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#6B7280;">
                · 본 메일은 발신 전용이며 회신되지 않습니다.<br />
                · 본인이 요청하지 않으셨다면 이 메일을 무시해 주세요.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#121212;text-align:center;">
              <div style="font-size:11px;color:#9CA3AF;">© ${new Date().getFullYear()} ARTS FACTORY · artsfactory.co.kr</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

    const text = `[Arts Factory] ${heading}\n\n${description}\n\n인증코드: ${code}\n유효시간: 10분\n\n본인이 요청하지 않으셨다면 이 메일을 무시해 주세요.`;

    try {
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                from,
                to: [to],
                subject,
                html,
                text,
            }),
        });

        if (!res.ok) {
            const errBody = await res.text().catch(() => '');
            console.error('[EMAIL] Resend API error:', res.status, errBody);
            return {
                ok: false,
                error: '인증 이메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.',
            };
        }

        return { ok: true };
    } catch (error) {
        console.error('[EMAIL] Resend network error:', error);
        return {
            ok: false,
            error: '이메일 서버 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.',
        };
    }
}
