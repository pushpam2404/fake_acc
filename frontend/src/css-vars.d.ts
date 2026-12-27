import 'react';

declare module 'react' {
  interface CSSProperties { '--rank'?: number; '--at'?: number; '--lift'?: number }
}
