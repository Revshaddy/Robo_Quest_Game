/** How each robot command is written in Python, with an example value. */
const VALUES: Record<string, string> = { drive_cm: '20', turn_deg: '90', wait: '1', set_motors: '50, 50', log: '"name", 0' };
export const signature = (command: string) => `${command}(${VALUES[command] ?? ''})`;
