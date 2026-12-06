// eslint-disable-next-line @next/next/no-document-import-in-page
import { Favicon } from "components/_document/favicon";
import { Font } from "components/_document/font";
import Document, { Head, Html, Main, NextScript } from "next/document";

class Root extends Document {
  render(): JSX.Element {
    // language=JavaScript
    return (
      <Html lang="en">
        <Head>
          {/* Scroll restoration is done by hand (see the script after <Main />),
              so the browser must not restore on its own as well. */}
          <script
            dangerouslySetInnerHTML={{
              __html: `try{if('scrollRestoration' in history){history.scrollRestoration='manual';}}catch(e){}`,
            }}
          />
          <Favicon />
          <Font />
          <link
            href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;600&display=swap"
            rel="stylesheet"
          />
        </Head>
        <body className="color-gray--slate bg-white [--line-color:theme(colors.gray.200/0.8)] d:bg-gray-900 d:bg-gradient-to-b d:from-black/40 d:to-black/40">
          <Main />
          {/* Scroll restore on reload, back/forward without bfcache, and hash
              links. It runs here, after the server-rendered page is parsed and
              before the deferred scripts, so nothing is hidden to wait for JS.
              A hash target wins over a saved position: the browser scrolls to
              the hash on its own while the page loads, so a saved position
              only flickers before the hash takes over. The position is applied
              again while the layout settles (fonts, images, hydration,
              content-visibility), and it stops when the reader scrolls. */}
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){try{var s=sessionStorage.getItem('scrollPos:'+location.pathname);var y=Number(s);var saved=s!==null&&y>0;var hash=location.hash;if(!saved&&!hash){return;}var w=window,d=document,done=false,ro=null,ev=['wheel','touchstart','keydown','mousedown'];function restore(){if(done){return;}var el=null;try{el=hash?d.querySelector(hash):null;}catch(e){}if(el){el.scrollIntoView();}else if(saved){w.scrollTo(0,y);}}function stop(){if(done){return;}done=true;ev.forEach(function(n){w.removeEventListener(n,stop,true);});if(ro){ro.disconnect();}}ev.forEach(function(n){w.addEventListener(n,stop,{capture:true,passive:true});});restore();if(w.ResizeObserver){ro=new ResizeObserver(restore);ro.observe(d.body);}d.addEventListener('DOMContentLoaded',restore);if(d.fonts&&d.fonts.ready){d.fonts.ready.then(restore);}w.addEventListener('load',function(){restore();setTimeout(stop,1000);});setTimeout(stop,10000);}catch(e){}})();`,
            }}
          />
          <NextScript />
        </body>
      </Html>
    );
  }
}

export default Root;
