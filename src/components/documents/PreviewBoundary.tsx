import { Component } from 'react'
import type { ReactNode } from 'react'

/** Renderer/chunk failures keep the modal's local Download and Close actions usable. */
export default class PreviewBoundary extends Component<{ children: ReactNode; message: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <p role="alert">{this.props.message}</p> : this.props.children }
}
