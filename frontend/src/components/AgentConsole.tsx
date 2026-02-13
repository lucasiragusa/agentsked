import { useState, useRef, useEffect, useCallback, memo, createContext, useContext, useMemo } from 'react'
import Box from '@mui/material/Box'
import TextField from '@mui/material/TextField'
import Collapse from '@mui/material/Collapse'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { PrismLight as SyntaxHighlighter } from 'react-syntax-highlighter'
import json from 'react-syntax-highlighter/dist/esm/languages/prism/json'
import sql from 'react-syntax-highlighter/dist/esm/languages/prism/sql'
import python from 'react-syntax-highlighter/dist/esm/languages/prism/python'
import type { Components } from 'react-markdown'
import type {
  ChatMessage,
  AgentContentBlock,
  AgentSSEMessage,
} from '../types'

SyntaxHighlighter.registerLanguage('json', json)
SyntaxHighlighter.registerLanguage('sql', sql)
SyntaxHighlighter.registerLanguage('python', python)

// Highlight context — lets HighlightButton read/set highlights without prop drilling
interface HighlightContextType {
  flights: string[]
  onHighlight: (ids: string[]) => void
}
const HighlightContext = createContext<HighlightContextType>({
  flights: [],
  onHighlight: () => {},
})

// Stable syntax theme using app palette
const codeTheme: Record<string, React.CSSProperties> = {
  'pre[class*="language-"]': {
    background: '#0B1021',
    margin: 0,
    padding: '8px 10px',
    borderRadius: '6px',
    fontSize: '11.5px',
    lineHeight: '1.5',
    overflowX: 'auto',
  },
  'code[class*="language-"]': {
    background: 'none',
    fontFamily: '"IBM Plex Mono", monospace',
    fontSize: '11.5px',
    color: '#C8CED8',
  },
  comment: { color: '#5A6478' },
  string: { color: '#00E5CC' },
  number: { color: '#F5A623' },
  keyword: { color: '#7B93DB' },
  boolean: { color: '#F5A623' },
  property: { color: '#E8ECF4' },
  operator: { color: '#8B8FA3' },
  punctuation: { color: '#5A6478' },
}

// Stable remarkPlugins array
const remarkPlugins = [remarkGfm]

// Stable components for ReactMarkdown
const markdownComponents: Components = {
  code({ className, children, ...rest }) {
    const match = /language-(\w+)/.exec(className || '')
    const text = String(children).replace(/\n$/, '')
    if (match) {
      return (
        <Box sx={{ my: 0.5, borderRadius: '6px', overflow: 'hidden', border: '1px solid #1E2438' }}>
          <Box sx={{
            px: 1, py: 0.25, bgcolor: '#0D1225', fontSize: '10px',
            color: '#5A6478', fontFamily: '"IBM Plex Mono", monospace',
            borderBottom: '1px solid #1E2438', textTransform: 'uppercase',
          }}>
            {match[1]}
          </Box>
          <SyntaxHighlighter
            style={codeTheme}
            language={match[1]}
            PreTag="div"
          >
            {text}
          </SyntaxHighlighter>
        </Box>
      )
    }
    return (
      <code
        {...rest}
        style={{
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '11.5px',
          background: 'rgba(0,229,204,0.08)',
          color: '#00E5CC',
          padding: '1px 5px',
          borderRadius: '3px',
        }}
      >
        {children}
      </code>
    )
  },
  p({ children }) {
    return <Box component="p" sx={{ m: 0, mb: 0.75, lineHeight: 1.55, '&:last-child': { mb: 0 } }}>{children}</Box>
  },
  ul({ children }) {
    return <Box component="ul" sx={{ m: 0, mb: 0.75, pl: 2.5, '&:last-child': { mb: 0 } }}>{children}</Box>
  },
  ol({ children }) {
    return <Box component="ol" sx={{ m: 0, mb: 0.75, pl: 2.5, '&:last-child': { mb: 0 } }}>{children}</Box>
  },
  li({ children }) {
    return <Box component="li" sx={{ mb: 0.25 }}>{children}</Box>
  },
  strong({ children }) {
    return <strong style={{ color: '#E8ECF4', fontWeight: 600 }}>{children}</strong>
  },
  em({ children }) {
    return <em style={{ color: '#A0A8B8' }}>{children}</em>
  },
  table({ children }) {
    return (
      <Box sx={{ overflowX: 'auto', my: 0.75, borderRadius: '6px', border: '1px solid #1E2438' }}>
        <Box component="table" sx={{
          width: '100%', borderCollapse: 'collapse', fontSize: '11.5px',
          fontFamily: '"IBM Plex Mono", monospace',
        }}>
          {children}
        </Box>
      </Box>
    )
  },
  th({ children }) {
    return (
      <Box component="th" sx={{
        px: 1, py: 0.5, textAlign: 'left', bgcolor: '#0D1225',
        borderBottom: '1px solid #1E2438', color: '#8B8FA3', fontWeight: 600,
      }}>
        {children}
      </Box>
    )
  },
  td({ children }) {
    return (
      <Box component="td" sx={{
        px: 1, py: 0.4, borderBottom: '1px solid #1E2438', color: '#C8CED8',
      }}>
        {children}
      </Box>
    )
  },
  hr() {
    return <Box component="hr" sx={{ border: 'none', borderTop: '1px solid #1E2438', my: 1 }} />
  },
  a({ href, children }) {
    return <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: '#00E5CC', textDecoration: 'none' }}>{children}</a>
  },
  h1({ children }) {
    return <Box component="h1" sx={{ fontSize: '15px', fontWeight: 700, color: '#E8ECF4', m: 0, mb: 0.5 }}>{children}</Box>
  },
  h2({ children }) {
    return <Box component="h2" sx={{ fontSize: '14px', fontWeight: 600, color: '#E8ECF4', m: 0, mb: 0.5 }}>{children}</Box>
  },
  h3({ children }) {
    return <Box component="h3" sx={{ fontSize: '13px', fontWeight: 600, color: '#E8ECF4', m: 0, mb: 0.5 }}>{children}</Box>
  },
  blockquote({ children }) {
    return (
      <Box component="blockquote" sx={{
        m: 0, mb: 0.75, pl: 1.5, borderLeft: '2px solid #2A3040', color: '#8B8FA3',
      }}>
        {children}
      </Box>
    )
  },
}

// --- Sub-components ---

function MarkdownContent({ text }: { text: string }) {
  return (
    <Box sx={{
      fontFamily: '"Barlow", "Inter", sans-serif',
      fontSize: '13px',
      color: '#C8CED8',
      lineHeight: 1.55,
      wordBreak: 'break-word',
    }}>
      <ReactMarkdown remarkPlugins={remarkPlugins} components={markdownComponents}>
        {text}
      </ReactMarkdown>
    </Box>
  )
}

function ThinkingBlock({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Box sx={{ my: 0.5 }}>
      <Box
        onClick={() => setOpen(p => !p)}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.75,
          cursor: 'pointer',
          bgcolor: 'rgba(139,143,163,0.08)',
          borderRadius: '12px',
          px: 1.25,
          py: 0.4,
          userSelect: 'none',
          transition: 'background-color 0.15s',
          '&:hover': { bgcolor: 'rgba(139,143,163,0.14)' },
        }}
      >
        <Box sx={{
          width: 6, height: 6, borderRadius: '50%', bgcolor: '#8B8FA3',
          ...(!open && { animation: 'shimmer 2s ease-in-out infinite' }),
        }} />
        <Box sx={{
          fontFamily: '"IBM Plex Mono", monospace', fontSize: '11px',
          color: '#8B8FA3', fontStyle: 'italic',
        }}>
          thinking
        </Box>
        <Box sx={{
          fontSize: '8px', color: '#5A6478',
          transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
          transition: 'transform 0.15s',
        }}>
          {'\u25B6'}
        </Box>
      </Box>
      <Collapse in={open} timeout={200}>
        <Box sx={{
          mt: 0.5, px: 1.5, py: 1,
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '11.5px',
          color: '#6A7088',
          fontStyle: 'italic',
          lineHeight: 1.5,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}>
          {text}
        </Box>
      </Collapse>
    </Box>
  )
}

function ToolCallCard({ name, input }: { name: string; input: Record<string, unknown> }) {
  const [open, setOpen] = useState(false)
  // Strip MCP prefix: "mcp__agentsked__query_schedule" → "query schedule"
  const displayName = name.replace(/^mcp__\w+__/, '').replace(/_/g, ' ')
  // Detect SQL content for special rendering
  const hasSql = typeof input.sql === 'string'
  const sqlText = hasSql ? (input.sql as string) : ''

  return (
    <Box sx={{
      my: 0.5, borderRadius: '8px', overflow: 'hidden',
      bgcolor: 'rgba(245,166,35,0.04)', border: '1px solid rgba(245,166,35,0.12)',
    }}>
      <Box
        onClick={() => setOpen(p => !p)}
        sx={{
          display: 'flex', alignItems: 'center', gap: 0.75,
          px: 1.25, py: 0.6, cursor: 'pointer', userSelect: 'none',
          transition: 'background-color 0.15s',
          '&:hover': { bgcolor: 'rgba(245,166,35,0.08)' },
        }}
      >
        <Box sx={{
          width: 8, height: 8, bgcolor: '#F5A623',
          transform: 'rotate(45deg)', borderRadius: '1.5px', flexShrink: 0,
        }} />
        <Box sx={{
          flex: 1, fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '11.5px', color: '#F5A623', fontWeight: 500,
        }}>
          {displayName}
        </Box>
        <Box sx={{
          fontSize: '10px', color: '#5A6478',
          transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
          transition: 'transform 0.15s',
        }}>
          {'\u25B6'}
        </Box>
      </Box>
      <Collapse in={open} timeout={200}>
        <Box sx={{ borderTop: '1px solid rgba(245,166,35,0.08)' }}>
          {hasSql ? (
            <SyntaxHighlighter style={codeTheme} language="sql" PreTag="div">
              {sqlText}
            </SyntaxHighlighter>
          ) : (
            <SyntaxHighlighter style={codeTheme} language="json" PreTag="div">
              {JSON.stringify(input, null, 2)}
            </SyntaxHighlighter>
          )}
        </Box>
      </Collapse>
    </Box>
  )
}

function ToolResultCard({ content, isError }: { content: string; isError: boolean }) {
  const [open, setOpen] = useState(false)
  const color = isError ? '#E55C5C' : '#00E5CC'
  const bgTint = isError ? 'rgba(229,92,92,0.04)' : 'rgba(0,229,204,0.04)'
  const borderTint = isError ? 'rgba(229,92,92,0.12)' : 'rgba(0,229,204,0.12)'
  const label = isError ? 'Error' : 'Result'
  const preview = content.length > 80 ? content.slice(0, 80) + '...' : content
  const hasMarkdown = /[*|#`\-\n]/.test(content) && content.length > 40

  return (
    <Box sx={{
      my: 0.5, borderRadius: '8px', overflow: 'hidden',
      bgcolor: bgTint, border: `1px solid ${borderTint}`,
    }}>
      <Box
        onClick={() => setOpen(p => !p)}
        sx={{
          display: 'flex', alignItems: 'center', gap: 0.75,
          px: 1.25, py: 0.6, cursor: 'pointer', userSelect: 'none',
          transition: 'background-color 0.15s',
          '&:hover': { bgcolor: isError ? 'rgba(229,92,92,0.08)' : 'rgba(0,229,204,0.08)' },
        }}
      >
        <Box sx={{
          width: 7, height: 7, borderRadius: '50%', bgcolor: color, flexShrink: 0,
        }} />
        <Box sx={{
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '11.5px', color, fontWeight: 500,
        }}>
          {label}
        </Box>
        {!open && (
          <Box sx={{
            flex: 1, fontFamily: '"IBM Plex Mono", monospace',
            fontSize: '10.5px', color: '#5A6478', overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap', ml: 0.5,
          }}>
            {preview}
          </Box>
        )}
        <Box sx={{
          fontSize: '10px', color: '#5A6478',
          transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
          transition: 'transform 0.15s', flexShrink: 0,
        }}>
          {'\u25B6'}
        </Box>
      </Box>
      <Collapse in={open} timeout={200}>
        <Box sx={{
          borderTop: `1px solid ${borderTint}`,
          px: 1.25, py: 1,
          maxHeight: 300, overflow: 'auto',
        }}>
          {hasMarkdown ? (
            <MarkdownContent text={content} />
          ) : (
            <Box
              component="pre"
              sx={{
                fontFamily: '"IBM Plex Mono", monospace',
                fontSize: '11.5px', color: '#A0A8B8',
                whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                m: 0, lineHeight: 1.5,
              }}
            >
              {content}
            </Box>
          )}
        </Box>
      </Collapse>
    </Box>
  )
}

function HighlightButton({ input }: { input: Record<string, unknown> }) {
  const { flights, onHighlight } = useContext(HighlightContext)
  const flightIds = (input.flight_ids as string[]) || []
  const label = (input.label as string) || `${flightIds.length} flights`

  const isActive = useMemo(() => {
    if (flightIds.length === 0 || flightIds.length !== flights.length) return false
    const set = new Set(flights)
    return flightIds.every(id => set.has(id))
  }, [flightIds, flights])

  const handleClick = () => {
    if (isActive) onHighlight([])
    else onHighlight(flightIds)
  }

  return (
    <Box
      onClick={handleClick}
      sx={{
        display: 'inline-flex', alignItems: 'center', gap: 0.75,
        my: 0.5, px: 1.25, py: 0.5,
        borderRadius: '8px', cursor: 'pointer', userSelect: 'none',
        bgcolor: isActive ? 'rgba(0,229,204,0.12)' : 'rgba(0,229,204,0.04)',
        border: `1px solid ${isActive ? 'rgba(0,229,204,0.3)' : 'rgba(0,229,204,0.12)'}`,
        transition: 'all 0.15s',
        '&:hover': { bgcolor: 'rgba(0,229,204,0.12)' },
      }}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <circle cx="7" cy="7" r="4" stroke="#00E5CC" strokeWidth="1.2" />
        <line x1="7" y1="1" x2="7" y2="4" stroke="#00E5CC" strokeWidth="1.2" />
        <line x1="7" y1="10" x2="7" y2="13" stroke="#00E5CC" strokeWidth="1.2" />
        <line x1="1" y1="7" x2="4" y2="7" stroke="#00E5CC" strokeWidth="1.2" />
        <line x1="10" y1="7" x2="13" y2="7" stroke="#00E5CC" strokeWidth="1.2" />
      </svg>
      <Box sx={{
        fontFamily: '"Barlow", "Inter", sans-serif',
        fontSize: '12px', color: '#00E5CC', fontWeight: 500,
      }}>
        {label}
      </Box>
      {isActive && (
        <Box sx={{ fontSize: '10px', color: '#5A6478', lineHeight: 1 }}>{'\u2715'}</Box>
      )}
    </Box>
  )
}

function AssistantAvatar() {
  return (
    <Box sx={{
      width: 20, height: 20, borderRadius: '50%', flexShrink: 0, mt: 0.25,
      background: 'radial-gradient(circle at 35% 35%, #00E5CC, #007A6D)',
    }} />
  )
}

function LoadingIndicator() {
  return (
    <Box sx={{
      display: 'flex', alignItems: 'flex-start', gap: 1,
      animation: 'fadeSlideIn 0.2s ease-out',
    }}>
      <AssistantAvatar />
      <Box sx={{
        display: 'flex', gap: 0.5, alignItems: 'center',
        bgcolor: '#151A2D', borderRadius: '10px',
        px: 1.5, py: 1, border: '1px solid #1E2438',
      }}>
        {[0, 1, 2].map(i => (
          <Box
            key={i}
            sx={{
              width: 6, height: 6, borderRadius: '50%', bgcolor: '#00E5CC',
              animation: 'dotPulse 1.4s ease-in-out infinite',
              animationDelay: `${i * 0.2}s`,
            }}
          />
        ))}
      </Box>
    </Box>
  )
}

function ContentBlockView({ block }: { block: AgentContentBlock }) {
  switch (block.type) {
    case 'text':
      return <MarkdownContent text={block.text} />
    case 'thinking':
      return <ThinkingBlock text={block.thinking} />
    case 'tool_use':
      if (block.name.endsWith('highlight_flights')) {
        return <HighlightButton input={block.input} />
      }
      return <ToolCallCard name={block.name} input={block.input} />
    case 'tool_result':
      return <ToolResultCard content={block.content} isError={block.is_error} />
    default:
      return null
  }
}

const MessageBubble = memo(function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user'

  if (isUser) {
    return (
      <Box sx={{
        alignSelf: 'flex-end', maxWidth: '85%',
        animation: 'fadeSlideIn 0.2s ease-out',
      }}>
        <Box sx={{
          bgcolor: '#0A3D3D', borderRadius: '10px',
          px: 1.5, py: 1, border: '1px solid #0D5050',
        }}>
          {message.blocks.map((block, i) => (
            <ContentBlockView key={i} block={block} />
          ))}
        </Box>
      </Box>
    )
  }

  return (
    <Box sx={{
      alignSelf: 'flex-start', maxWidth: '92%',
      display: 'flex', gap: 1, alignItems: 'flex-start',
      animation: 'fadeSlideIn 0.2s ease-out',
    }}>
      <AssistantAvatar />
      <Box sx={{
        flex: 1, minWidth: 0,
        bgcolor: '#151A2D', borderRadius: '10px',
        px: 1.5, py: 1, border: '1px solid #1E2438',
      }}>
        {message.blocks.map((block, i) => (
          <ContentBlockView key={i} block={block} />
        ))}
      </Box>
    </Box>
  )
})

// --- Main component ---

interface Props {
  scheduleId: string | null
  highlightedFlights: string[]
  onHighlightFlights: (ids: string[]) => void
}

let msgCounter = 0
function nextId() {
  return `msg-${++msgCounter}-${Date.now()}`
}

export default function AgentConsole({ scheduleId, highlightedFlights, onHighlightFlights }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [inputFocused, setInputFocused] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const highlightCtx = useMemo(() => ({
    flights: highlightedFlights,
    onHighlight: onHighlightFlights,
  }), [highlightedFlights, onHighlightFlights])

  // Smart auto-scroll: only scroll if user is near bottom
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 100
    if (nearBottom) el.scrollTop = el.scrollHeight
  }, [messages])

  const sendMessage = useCallback(async () => {
    const text = input.trim()
    if (!text || loading) return

    setInput('')
    setLoading(true)

    // Add user message
    const userMsg: ChatMessage = {
      id: nextId(),
      role: 'user',
      blocks: [{ type: 'text', text }],
      timestamp: Date.now(),
    }
    setMessages(prev => [...prev, userMsg])

    // Create a placeholder assistant message that we'll accumulate into
    const assistantId = nextId()
    const accumulatedBlocks: AgentContentBlock[] = []

    try {
      abortRef.current = new AbortController()
      const res = await fetch('/api/agent/chat/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, schedule_id: scheduleId }),
        signal: abortRef.current.signal,
      })

      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const payload = line.slice(6)
          if (payload === '[DONE]') continue

          try {
            const msg: AgentSSEMessage = JSON.parse(payload)

            if (msg.type === 'assistant') {
              accumulatedBlocks.push(...msg.content)
              setMessages(prev => {
                const existing = prev.find(m => m.id === assistantId)
                if (existing) {
                  return prev.map(m =>
                    m.id === assistantId
                      ? { ...m, blocks: [...accumulatedBlocks] }
                      : m
                  )
                }
                return [
                  ...prev,
                  {
                    id: assistantId,
                    role: 'assistant',
                    blocks: [...accumulatedBlocks],
                    timestamp: Date.now(),
                  },
                ]
              })
            } else if (msg.type === 'error') {
              accumulatedBlocks.push({
                type: 'text',
                text: `Error: ${msg.message}`,
              })
              setMessages(prev => {
                const existing = prev.find(m => m.id === assistantId)
                if (existing) {
                  return prev.map(m =>
                    m.id === assistantId
                      ? { ...m, blocks: [...accumulatedBlocks] }
                      : m
                  )
                }
                return [
                  ...prev,
                  {
                    id: assistantId,
                    role: 'assistant',
                    blocks: [...accumulatedBlocks],
                    timestamp: Date.now(),
                  },
                ]
              })
            }
            // result messages are ignored (stream end marker)
          } catch {
            // skip malformed JSON
          }
        }
      }
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      const errText = e instanceof Error ? e.message : 'Unknown error'
      setMessages(prev => [
        ...prev,
        {
          id: nextId(),
          role: 'assistant',
          blocks: [{ type: 'text', text: `Connection error: ${errText}` }],
          timestamp: Date.now(),
        },
      ])
    } finally {
      setLoading(false)
      abortRef.current = null
    }
  }, [input, loading, scheduleId])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  return (
    <HighlightContext.Provider value={highlightCtx}>
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        bgcolor: '#0E1325',
      }}
    >
      {/* Messages area */}
      <Box
        ref={scrollRef}
        sx={{
          flex: 1,
          overflow: 'auto',
          px: 1.5,
          py: 1,
          display: 'flex',
          flexDirection: 'column',
          gap: 1.25,
          '&::-webkit-scrollbar': { width: 6 },
          '&::-webkit-scrollbar-thumb': {
            bgcolor: '#2A3040',
            borderRadius: 3,
          },
        }}
      >
        {messages.length === 0 && (
          <Box
            sx={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.5,
              px: 2,
            }}
          >
            <Box sx={{
              width: 10, height: 10, borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 35%, #00E5CC, #007A6D)',
            }} />
            <Box sx={{
              color: '#5A6478',
              fontFamily: '"Barlow", "Inter", sans-serif',
              fontSize: '13px',
              textAlign: 'center',
              lineHeight: 1.5,
            }}>
              {scheduleId
                ? 'Schedule loaded. Ask a question.'
                : 'No schedule loaded.\nLoad one from the Rotation Chart.'}
            </Box>
          </Box>
        )}
        {messages.map(msg => (
          <MessageBubble key={msg.id} message={msg} />
        ))}
        {loading && <LoadingIndicator />}
      </Box>

      {/* Input area */}
      <Box sx={{ p: 1, borderTop: '1px solid #1E2438' }}>
        <Box sx={{
          display: 'flex', alignItems: 'flex-end',
          bgcolor: '#151A2D', borderRadius: '12px',
          border: '1px solid',
          borderColor: inputFocused ? '#00E5CC' : '#2A3040',
          transition: 'border-color 0.15s',
          px: 1, py: 0.25,
        }}>
          <TextField
            fullWidth
            multiline
            maxRows={4}
            variant="standard"
            placeholder="Ask about the schedule..."
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            disabled={loading}
            slotProps={{
              input: {
                disableUnderline: true,
              },
            }}
            sx={{
              '& .MuiInputBase-root': {
                fontFamily: '"Barlow", "Inter", sans-serif',
                fontSize: '13px',
                color: '#E8ECF4',
                py: 0.75,
              },
              '& .MuiInputBase-input': {
                '&::placeholder': { color: '#5A6478', opacity: 1 },
              },
            }}
          />
          <Box
            component="button"
            onClick={sendMessage}
            disabled={loading || !input.trim()}
            sx={{
              width: 28, height: 28, borderRadius: '8px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              bgcolor: (loading || !input.trim()) ? 'transparent' : '#00E5CC',
              border: 'none', cursor: (loading || !input.trim()) ? 'default' : 'pointer',
              mb: 0.5, flexShrink: 0,
              transition: 'background-color 0.15s',
              '&:hover:not(:disabled)': { bgcolor: '#00CCB5' },
            }}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path
                d="M7 12V2M7 2L3 6M7 2L11 6"
                stroke={(loading || !input.trim()) ? '#2A3040' : '#0B1021'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Box>
        </Box>
      </Box>
    </Box>
    </HighlightContext.Provider>
  )
}
