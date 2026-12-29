import { useCallback, useEffect, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from './supabase.js'

function makeClientId(role) {
  return `${role}-${Math.random().toString(36).slice(2, 10)}`
}

export function createLiveSession({ roomKey, role, clientId, onMessage }) {
  const seen = new Set()
  const useSupabase = Boolean(isSupabaseConfigured && supabase && typeof supabase.channel === 'function')
  let broadcast = null
  let supaChannel = null
  let closed = false
  let subscribed = false
  const pending = []

  const receive = (message) => {
    if (closed || !message || message.roomKey !== roomKey) return
    if (message.id) {
      if (seen.has(message.id)) return
      seen.add(message.id)
    }
    onMessage?.(message)
  }

  const deliverSupabase = (message) => {
    if (!supaChannel || closed) return
    Promise.resolve(supaChannel.send({ type: 'broadcast', event: 'message', payload: message })).catch(() => {})
  }

  if (useSupabase) {
    supaChannel = supabase.channel(`gambit-live:${roomKey}`, {
      config: { broadcast: { self: false }, presence: { key: clientId } },
    })
    supaChannel.on('broadcast', { event: 'message' }, (payload) => receive(payload?.payload))
    supaChannel.subscribe((status) => {
      subscribed = status === 'SUBSCRIBED'
      if (subscribed) {
        Promise.resolve(supaChannel.track({ role, clientId })).catch(() => {})
        // Flush anything requested before the channel finished joining.
        pending.splice(0).forEach((message) => deliverSupabase(message))
      }
    })
  } else if (typeof BroadcastChannel !== 'undefined') {
    broadcast = new BroadcastChannel(`gambit-live:${roomKey}`)
    broadcast.onmessage = (event) => receive(event.data)
  }

  function send(type, payload) {
    if (closed) return
    const message = {
      id: `${clientId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      roomKey,
      type,
      payload,
      from: clientId,
      role,
      at: Date.now(),
    }
    if (broadcast) broadcast.postMessage(message)
    if (supaChannel) {
      if (subscribed) deliverSupabase(message)
      else pending.push(message)
    }
  }

  function close() {
    closed = true
    try {
      broadcast?.close()
    } catch {
      /* ignore */
    }
    if (supaChannel) {
      try {
        supaChannel.untrack()
        supabase.removeChannel(supaChannel)
      } catch {
        /* ignore */
      }
    }
  }

  return {
    send,
    close,
    transport: supaChannel ? 'supabase-realtime' : broadcast ? 'broadcast-channel' : 'none',
  }
}

export function useLiveSession({ classroomId, level, role, onMessage }) {
  const clientIdRef = useRef(makeClientId(role || 'guest'))
  const handlerRef = useRef(onMessage)
  handlerRef.current = onMessage
  const sessionRef = useRef(null)
  const [transport, setTransport] = useState('none')
  const roomKey = classroomId && level ? `${classroomId}:${level}` : ''

  useEffect(() => {
    if (!roomKey) return undefined
    const session = createLiveSession({
      roomKey,
      role,
      clientId: clientIdRef.current,
      onMessage: (message) => handlerRef.current?.(message),
    })
    sessionRef.current = session
    setTransport(session.transport)
    return () => {
      session.close()
      if (sessionRef.current === session) sessionRef.current = null
    }
  }, [roomKey, role])

  const send = useCallback((type, payload) => {
    sessionRef.current?.send(type, payload)
  }, [])

  return { send, transport, clientId: clientIdRef.current }
}
