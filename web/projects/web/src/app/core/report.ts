/** Where reports (abuse, spam, child safety) go. Also listed on /child-safety.html. */
export const REPORT_EMAIL = 'zetxc996@gmail.com';

/** A mailto: link for a report about the content at `link`, opened in the user's email app. */
export function reportMailto(subject: string, link: string): string {
  const body =
    'What is wrong? Describe the problem (spam, harassment, harm to children, illegal content, other):\n\n\n\n' +
    `Link: ${link}`;
  return `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function reportPost(username: string, link: string): void {
  location.href = reportMailto(`Report: post by @${username}`, link);
}

export function reportUser(username: string): void {
  location.href = reportMailto(`Report: user @${username}`, `${location.origin}/${username}`);
}
