import { useEffect, useState } from 'react';
import type { Services } from './services';
import { SessionPage } from './SessionPage';
import { EditorPage } from './EditorPage';

export const App = ({ services }: { services: Services }) => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  const editor = hash === '#/editor';
  useEffect(() => services.setRole(editor ? 'editor' : 'caseworker'), [editor, services]);
  return (
    <>
      <a className="skip-link" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById('main-content')?.focus();}}>Skip to main content</a>
      <header className="top">
        <strong className="brand">Rightful <small>3.1</small></strong>
        <span className="muted">Independent benefits guidance</span>
        <nav aria-label="Main navigation"><a href="#/" aria-current={!editor?'page':undefined}>Family workspace</a><a href="#/editor" aria-current={editor?'page':undefined}>Law editor</a></nav>
      </header>
      <main id="main-content" tabIndex={-1}><div hidden={editor}><SessionPage services={services} /></div>{editor && <EditorPage services={services} />}</main>
    </>
  );
};
