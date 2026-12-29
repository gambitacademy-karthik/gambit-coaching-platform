import { useEffect, useRef, useState } from 'react'
import Icon from './Icons.jsx'

function normalizeTokens(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/[^a-z0-9=\-\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

export function evaluateAnswer(answer, solution) {
  const solutionTokens = normalizeTokens(solution)
  if (!solutionTokens.length) return null
  const answerTokens = normalizeTokens(answer)
  if (!answerTokens.length) return false
  if (answerTokens.length < solutionTokens.length) return false
  return solutionTokens.every((token, index) => answerTokens[index] === token)
}

function formatSeconds(seconds) {
  const value = Math.max(0, Math.ceil(seconds))
  const mins = Math.floor(value / 60)
  const secs = value % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function QuestionPrompt({ question, onSubmit, onDismiss }) {
  const [answer, setAnswer] = useState('')
  const [remaining, setRemaining] = useState(question.timeSeconds)
  const [result, setResult] = useState(null)
  const submittedRef = useRef(false)
  const startedRef = useRef(Date.now())
  const answerRef = useRef('')
  const onSubmitRef = useRef(onSubmit)
  onSubmitRef.current = onSubmit
  answerRef.current = answer

  function submit(finalAnswer, timedOut = false) {
    if (submittedRef.current) return
    submittedRef.current = true
    const cleanAnswer = String(finalAnswer || '').trim()
    const correctness = evaluateAnswer(cleanAnswer, question.solution)
    let awarded = 0
    if (cleanAnswer) {
      if (correctness === null) awarded = question.points
      else awarded = correctness ? question.points : -question.negativePoints
    }
    const outcome = { answer: cleanAnswer, correct: correctness, awarded, timedOut }
    setResult(outcome)
    onSubmitRef.current?.(outcome)
  }

  useEffect(() => {
    submittedRef.current = false
    startedRef.current = Date.now()
    setAnswer('')
    setResult(null)
    setRemaining(question.timeSeconds)
    const timer = window.setInterval(() => {
      const elapsed = (Date.now() - startedRef.current) / 1000
      const left = Math.max(0, question.timeSeconds - elapsed)
      setRemaining(left)
      if (left <= 0) {
        window.clearInterval(timer)
        submit(answerRef.current, true)
      }
    }, 250)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id])

  function handleSubmit(event) {
    event.preventDefault()
    submit(answer, false)
  }

  const percent = question.timeSeconds > 0 ? Math.max(0, Math.min(100, (remaining / question.timeSeconds) * 100)) : 0

  return (
    <div className="question-prompt-overlay" role="dialog" aria-modal="true" aria-label="Question from coach">
      <div className="question-prompt-card">
        <div className="question-prompt-head">
          <span className="question-tag"><Icon name="help" size={15} /> Coach asks</span>
          {!result && <span className={`question-timer ${remaining <= 10 ? 'urgent' : ''}`}>{formatSeconds(remaining)}</span>}
        </div>
        <h2>{question.title}</h2>
        <div className="question-meta-row">
          <span>⏱ {question.timeSeconds}s</span>
          <span>+{question.points} points</span>
          <span>−{question.negativePoints} negative</span>
        </div>

        {!result ? (
          <>
            <div className="question-timebar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
            <form className="question-form" onSubmit={handleSubmit}>
              <label>
                <span>Your answer</span>
                <input
                  autoFocus
                  type="text"
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  placeholder="Type your move or line, e.g. Nf3"
                  aria-label="Your answer"
                />
              </label>
              <button type="submit" className="btn btn-primary btn-lg">Submit answer</button>
            </form>
          </>
        ) : (
          <div className={`question-result ${result.correct === false ? 'wrong' : result.correct === true ? 'right' : 'open'}`}>
            {result.timedOut && <span className="question-timeout">Time is up</span>}
            <strong>
              {result.correct === true ? 'Correct!' : result.correct === false ? 'Not quite.' : result.answer ? 'Answer submitted.' : 'No answer submitted.'}
            </strong>
            <p className="question-award">
              {result.awarded > 0 ? `+${result.awarded}` : result.awarded < 0 ? `${result.awarded}` : '0'} points
            </p>
            {result.answer && <p className="question-your-answer">Your answer: <b>{result.answer}</b></p>}
            {question.solution && <p className="question-solution">Solution: <b>{question.solution}</b></p>}
            <button type="button" className="btn btn-primary" onClick={() => onDismiss?.()}>Continue class</button>
          </div>
        )}
      </div>
    </div>
  )
}
