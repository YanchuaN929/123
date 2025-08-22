export interface PasswordValidationResult {
	ok: boolean
	reasons: string[]
}

export function validatePasswordComplexity(password: string): PasswordValidationResult {
	const reasons: string[] = []
	if (!password || password.length < 8) reasons.push('min_length_8')
	if (!/[a-z]/.test(password)) reasons.push('need_lowercase')
	if (!/[A-Z]/.test(password)) reasons.push('need_uppercase')
	if (!/[0-9]/.test(password)) reasons.push('need_digit')
	if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password)) reasons.push('need_special')
	return { ok: reasons.length === 0, reasons }
}

export function generateStrongTemporaryPassword(): string {
	// Ensure each category is present
	const lower = 'abcdefghijklmnopqrstuvwxyz'
	const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
	const digits = '0123456789'
	const specials = '!@#$%^&*()_+-=[]{};:",.<>/?'
	function pick(s: string) { return s[Math.floor(Math.random() * s.length)] }
	let base = pick(lower) + pick(upper) + pick(digits) + pick(specials)
	const all = lower + upper + digits + specials
	while (base.length < 12) base += pick(all)
	// shuffle
	return base.split('').sort(() => Math.random() - 0.5).join('')
}


