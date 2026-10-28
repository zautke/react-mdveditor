# New document stays Markdown

Paste this from a newly created Markdown tab. Code samples are documentation content:

```tsx
import { useState } from 'react'

export default function Example() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>{count}</button>
}
```
