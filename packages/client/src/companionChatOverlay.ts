import type { CompanionChatMessage } from './companionChat';

export interface CompanionChatOverlayOptions {
  onSend: (
    message: string,
    history: CompanionChatMessage[],
  ) => Promise<string>;
  onClose: () => void;
}

export class CompanionChatOverlay {
  private readonly root: HTMLElement;
  private readonly name: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly messages: HTMLElement;
  private readonly form: HTMLFormElement;
  private readonly input: HTMLInputElement;
  private readonly sendButton: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly onSend: CompanionChatOverlayOptions['onSend'];
  private readonly onClose: CompanionChatOverlayOptions['onClose'];
  private history: CompanionChatMessage[] = [];
  private fallback = '';
  private busy = false;
  private session = 0;

  constructor(options: CompanionChatOverlayOptions) {
    this.onSend = options.onSend;
    this.onClose = options.onClose;
    this.root = requireElement('companion-chat');
    this.name = requireElement('companion-chat-name');
    this.closeButton = requireElement<HTMLButtonElement>('companion-chat-close');
    this.messages = requireElement('companion-chat-messages');
    this.form = requireElement<HTMLFormElement>('companion-chat-form');
    this.input = requireElement<HTMLInputElement>('companion-chat-input');
    this.sendButton = requireElement<HTMLButtonElement>('companion-chat-send');
    this.status = requireElement('companion-chat-status');

    this.form.addEventListener('submit', this.handleSubmit);
    this.closeButton.addEventListener('click', this.handleClose);
    this.input.addEventListener('keydown', this.handleInputKeyDown);
  }

  show(name: string, greeting: string, fallback: string): void {
    this.session++;
    this.history = [{ role: 'assistant', content: greeting }];
    this.fallback = fallback;
    this.name.textContent = name;
    this.messages.replaceChildren();
    this.root.hidden = false;
    this.root.setAttribute('aria-hidden', 'false');
    this.input.value = '';
    this.setStatus('');
    this.setBusy(false);
    this.appendMessage('assistant', greeting);
    requestAnimationFrame(() => {
      if (!this.root.hidden) {
        this.input.focus({ preventScroll: true });
      }
    });
  }

  hide(): void {
    this.session++;
    this.root.hidden = true;
    this.root.setAttribute('aria-hidden', 'true');
    this.setBusy(false);
    this.setStatus('');
    this.input.blur();
  }

  isOpen(): boolean {
    return !this.root.hidden;
  }

  destroy(): void {
    this.form.removeEventListener('submit', this.handleSubmit);
    this.closeButton.removeEventListener('click', this.handleClose);
    this.input.removeEventListener('keydown', this.handleInputKeyDown);
    this.hide();
  }

  private readonly handleClose = (): void => {
    this.onClose();
  };

  private readonly handleInputKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.onClose();
    }
  };

  private readonly handleSubmit = async (event: Event): Promise<void> => {
    event.preventDefault();
    if (this.busy || this.root.hidden) {
      return;
    }

    const message = this.input.value.trim();
    if (!message) {
      return;
    }

    const history = this.history.slice(-10);
    this.history.push({ role: 'user', content: message });
    this.appendMessage('user', message);
    this.input.value = '';
    this.setStatus('Pensando...');
    this.setBusy(true);
    const session = this.session;

    try {
      const reply = await this.onSend(message, history);
      if (session !== this.session || this.root.hidden) {
        return;
      }
      const content = reply.trim();
      if (!content) {
        throw new Error('Respuesta vacía');
      }
      this.history.push({ role: 'assistant', content });
      this.appendMessage('assistant', content);
      this.setStatus('');
    } catch {
      if (session !== this.session || this.root.hidden) {
        return;
      }
      const content =
        this.fallback || 'No puedo responder ahora... pero sigo contigo.';
      this.history.push({ role: 'assistant', content });
      this.appendMessage('assistant', content);
      this.setStatus('No pude contactar a la IA. Intenta de nuevo.');
    } finally {
      if (session === this.session && !this.root.hidden) {
        this.setBusy(false);
        this.input.focus({ preventScroll: true });
      }
    }
  };

  private appendMessage(role: 'user' | 'assistant', text: string): void {
    const bubble = document.createElement('div');
    bubble.className =
      `companion-chat__message companion-chat__message--${role}`;
    bubble.textContent = text;
    this.messages.append(bubble);
    this.messages.scrollTop = this.messages.scrollHeight;
  }

  private setBusy(busy: boolean): void {
    this.busy = busy;
    this.input.disabled = busy;
    this.sendButton.disabled = busy;
  }

  private setStatus(text: string): void {
    this.status.textContent = text;
  }
}

function requireElement<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Falta el elemento #${id} para el chat de compañeros`);
  }
  return element as T;
}
