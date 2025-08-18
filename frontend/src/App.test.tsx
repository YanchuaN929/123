import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

test('opens and closes modal', async () => {
	render(<App />)
	const btn = screen.getByRole('button', { name: /open modal/i })
	await userEvent.click(btn)
	expect(await screen.findByText(/hello headless ui/i)).toBeInTheDocument()
	await userEvent.click(screen.getByRole('button', { name: /close/i }))
	expect(screen.queryByText(/hello headless ui/i)).not.toBeInTheDocument()
})


