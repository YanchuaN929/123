import { Fragment, useState } from 'react'
import { Dialog, Transition } from '@headlessui/react'

export default function App() {
	const [open, setOpen] = useState(false)
	return (
		<div className="min-h-screen bg-gray-50 text-gray-900">
			<header className="px-4 py-3 shadow bg-white">
				<h1 className="text-lg font-semibold">OA Frontend</h1>
			</header>
			<main className="p-6">
				<button
					className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700"
					onClick={() => setOpen(true)}
				>
					Open Modal
				</button>
				<Transition.Root show={open} as={Fragment}>
					<Dialog as="div" className="relative z-10" onClose={setOpen}>
						<Transition.Child
							as={Fragment}
							enter="ease-out duration-300"
							enterFrom="opacity-0"
							enterTo="opacity-100"
							leave="ease-in duration-200"
							leaveFrom="opacity-100"
							leaveTo="opacity-0"
						>
							<div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" />
						</Transition.Child>

						<div className="fixed inset-0 z-10 overflow-y-auto">
							<div className="flex min-h-full items-end justify-center p-4 text-center sm:items-center sm:p-0">
								<Transition.Child
									as={Fragment}
									enter="ease-out duration-300"
									enterFrom="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
									enterTo="opacity-100 translate-y-0 sm:scale-100"
									leave="ease-in duration-200"
									leaveFrom="opacity-100 translate-y-0 sm:scale-100"
									leaveTo="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
								>
									<Dialog.Panel className="relative transform overflow-hidden rounded-lg bg-white px-4 pb-4 pt-5 text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-lg sm:p-6">
										<div>
											<Dialog.Title as="h3" className="text-base font-semibold leading-6 text-gray-900">
												Hello Headless UI
											</Dialog.Title>
											<p className="mt-2 text-sm text-gray-600">React + Vite + TS + Tailwind + Headless UI</p>
										</div>
										<div className="mt-5 sm:mt-6">
											<button
												className="inline-flex w-full justify-center rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
												onClick={() => setOpen(false)}
											>
												Close
											</button>
										</div>
									</Dialog.Panel>
								</Transition.Child>
							</div>
						</div>
					</Dialog>
				</Transition.Root>
			</main>
		</div>
	)
}


