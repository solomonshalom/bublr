import { useCallback } from 'react'
import { useRouter } from 'next/router'

/** Open and close the side panels from anywhere in the console. */
export function useAdminNav() {
  const router = useRouter()
  const go = useCallback(
    (key, id) => {
      const query = { ...router.query }
      delete query.post
      delete query.writer
      if (key && id) query[key] = id
      const method = key ? 'push' : 'replace'
      router[method]({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false })
    },
    [router]
  )
  return {
    openPost: useCallback(id => go('post', id), [go]),
    openWriter: useCallback(id => go('writer', id), [go]),
    closePanel: useCallback(() => go(null), [go]),
  }
}
