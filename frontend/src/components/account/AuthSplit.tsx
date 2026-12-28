import type { ReactNode } from 'react';

type AuthSplitProps = {
  photoTitle: ReactNode;
  photoDescription: string;
  title: string;
  introduction: string;
  children: ReactNode;
};

export function AuthSplit({ photoTitle, photoDescription, title, introduction, children }: AuthSplitProps) {
  return (
    <div className="account-stage">
      <div className="account-photo">
        <span className="account-photo-credit">Photo: Zouhier Photography</span>
        <div className="account-photo-copy">
          <p className="account-photo-title">{photoTitle}</p>
          <p className="account-photo-description">{photoDescription}</p>
        </div>
      </div>
      <section className="account-form-area" aria-labelledby="account-title">
        <div className="account-form-inner">
          <h1 className="account-title" id="account-title">{title}</h1>
          <p className="account-intro">{introduction}</p>
          {children}
        </div>
      </section>
    </div>
  );
}
