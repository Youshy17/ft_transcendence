import { useRef, useState } from 'react';
import { PICTURE_TYPES } from '../../api/competitionQueries';
import { megabytes, pictureProblem } from './pictures';
import { Button } from './WorkspaceUi';
import { ui } from './uiClasses';

type PicturePickerProps = {
  id: string;
  // "logo", "cover picture"
  noun: string;
  maxBytes: number;
  hasPicture: boolean;
  // upload: the picture is sent as soon as it is chosen. choose: the form sends it later (a team or tournament being created).
  mode?: 'upload' | 'choose';
  pending?: 'upload' | 'remove';
  onChoose: (file: File) => void;
  onRemove?: () => void;
  // a message from the parent, such as the service's answer
  error?: string;
};

// The buttons to choose, change and remove a picture. The parent shows the picture itself.
export function PicturePicker({ id, noun, maxBytes, hasPicture, mode = 'upload', pending, onChoose, onRemove, error }: PicturePickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = pending !== undefined;

  const choose = (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    const found = pictureProblem(file, maxBytes);
    setProblem(found);
    if (!found) onChoose(file);
  };
  const remove = () => {
    setProblem(null);
    onRemove?.();
  };
  const label = mode === 'choose' ? (hasPicture ? 'Choose another' : `Choose a ${noun}`) : (hasPicture ? `Change ${noun}` : `Upload a ${noun}`);
  const message = problem ?? error;

  return (
    <div className="workspace-picture-picker">
      <div className="flex flex-wrap gap-2">
        <input ref={input} type="file" accept={PICTURE_TYPES.join(',')} className="visually-hidden" id={id} tabIndex={-1}
          aria-label={`Choose a ${noun}`} onChange={(event) => choose(event.target.files?.[0])} />
        <Button variant={hasPicture ? 'secondary' : 'primary'} pending={pending === 'upload'} disabled={busy} onClick={() => input.current?.click()}>
          {label}
        </Button>
        {hasPicture && onRemove && <Button variant="ghost" pending={pending === 'remove'} disabled={busy} onClick={remove}>Remove</Button>}
      </div>
      <p className="workspace-picture-hint">PNG, JPEG or WebP, up to {megabytes(maxBytes)}.</p>
      {message && <p className={ui.error} role="alert">{message}</p>}
    </div>
  );
}
