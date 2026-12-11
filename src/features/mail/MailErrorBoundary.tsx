import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = Readonly<{ children: ReactNode; label: string }>
type State = Readonly<{ failed: boolean }>

export class MailErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    return undefined
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert">
        <p>The app could not load {this.props.label}. Check your connection.</p>
        <button
          type="button"
          onClick={() => {
            this.setState({ failed: false })
          }}
        >
          Try again
        </button>
      </div>
    )
  }
}
