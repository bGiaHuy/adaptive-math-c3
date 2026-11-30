import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';
import JSZip = require('jszip');
import { aiConfig, aiRequestBody, aiRequestHeaders, aiSecrets } from '../src/modules/ai/ai.config';
import { ExamAiService } from '../src/modules/assignment/exam-ai.service';
import { DiagnosticSupplementService } from '../src/modules/diagnostic/diagnostic-supplement.service';
import { MathReviewService } from '../src/modules/student/math-review.service';
import { THPT_DIAGNOSTIC_MATRICES } from '../src/modules/question/diagnostic-blueprint';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('DeepSeek AI provider integration', () => {
  it('configures DeepSeek defaults, headers, thinking mode and credential validation', () => {
    const cfg = aiConfig({
      AI_ENABLED: 'true',
      AI_PROVIDER: 'deepseek',
      DEEPSEEK_API_KEY: 'sk-test-deepseek-key-1234567890123456'
    });
    expect(cfg.enabled).toBe(true);
    expect(cfg.provider).toBe('deepseek');
    expect(cfg.model).toBe('deepseek-flash');
    expect(cfg.endpoint).toBe('https://api.deepseek.com/anthropic/v1/messages');
    expect(cfg.prices).toEqual({ input: 0.3, output: 1.2 });

    expect(aiRequestHeaders(cfg, { DEEPSEEK_API_KEY: 'sk-test-deepseek-key-1234567890123456' })).toEqual({
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      'x-api-key': 'sk-test-deepseek-key-1234567890123456'
    });
    expect(aiRequestBody(cfg, { model: 'deepseek-flash', max_tokens: 100 }, {})).toMatchObject({
      model: 'deepseek-flash',
      max_tokens: 100,
      thinking: { type: 'disabled' }
    });
    expect(aiRequestBody(cfg, { model: 'deepseek-flash', max_tokens: 100 }, { AI_THINKING: 'enabled' })).not.toHaveProperty('thinking');

    expect(() => aiConfig({ AI_ENABLED: 'true', AI_PROVIDER: 'deepseek' })).toThrow('Missing server-side AI credential.');
    expect(() => aiConfig({ AI_PROVIDER: 'deepseek', AI_BASE_URL: 'http://api.deepseek.com' })).toThrow('Invalid AI_BASE_URL.');
    expect(() => aiConfig({ AI_PROVIDER: 'deepseek', AI_MODEL: 'unknown-model' })).toThrow('AI_MODEL must use an explicitly priced model.');
    expect(aiSecrets({ DEEPSEEK_API_KEY: 'sk-ds-123' })).toEqual(['sk-ds-123']);
  });

  it('routes teacher ExamAiService requests to DeepSeek Anthropic endpoint', async () => {
    vi.stubEnv('AI_ENABLED', 'true');
    vi.stubEnv('AI_PROVIDER', 'deepseek');
    vi.stubEnv('AI_MODEL', 'deepseek-flash');
    vi.stubEnv('DEEPSEEK_API_KEY', 'sk-ds-exam-test-key-1234567890123456');
    vi.stubEnv('SESSION_SECRET', 'test-session-secret-at-least-32-chars');

    const question = {
      questionType: 'SHORT_ANSWER',
      content: 'Giải phương trình $x - 5 = 2$.',
      difficulty: 'EASY',
      shortAnswer: { mode: 'NUMERIC', acceptedAnswers: ['7'], tolerance: 0, instructions: 'Nhập một số nguyên.' }
    };
    const budget = { reserve: vi.fn().mockResolvedValue({ id: 'exam-res' }), settle: vi.fn(), fail: vi.fn() };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          stop_reason: 'end_turn',
          usage: { input_tokens: 100, output_tokens: 50 },
          content: [{ type: 'text', text: JSON.stringify({ questions: [question] }) }]
        }),
        { headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const zip = new JSZip();
    zip.file('ppt/slides/slide1.xml', '<p:sld><a:t>Phương trình bậc nhất một ẩn và cách giải tìm x.</a:t></p:sld>');
    const file = { originalname: 'lesson.pptx', buffer: await zip.generateAsync({ type: 'nodebuffer' }) };
    const result = await new ExamAiService(budget as any).generate('teacher-1', '127.0.0.1', file, {
      counts: JSON.stringify({ SINGLE_CHOICE: 0, TRUE_FALSE: 0, SHORT_ANSWER: 1 })
    });

    expect(result.questions).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.deepseek.com/anthropic/v1/messages');
    expect(fetchMock.mock.calls[0][1].headers['x-api-key']).toBe('sk-ds-exam-test-key-1234567890123456');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      model: 'deepseek-flash',
      thinking: { type: 'disabled' }
    });
    expect(budget.settle).toHaveBeenCalledWith('exam-res', 100, 50, { task: 'TEACHER_EXAM' });
  });

  it('routes DiagnosticSupplementService requests to DeepSeek', async () => {
    vi.stubEnv('AI_ENABLED', 'true');
    vi.stubEnv('AI_PROVIDER', 'deepseek');
    vi.stubEnv('AI_MODEL', 'deepseek-flash');
    vi.stubEnv('DEEPSEEK_API_KEY', 'sk-ds-diag-test-key-1234567890123456');
    vi.stubEnv('SESSION_SECRET', 'test-session-secret-at-least-32-chars');

    const slot = { slotId: 'supplement-1', skillId: 'skill12', questionType: 'SHORT_ANSWER', cognitiveLevel: 'APPLYING', difficulty: 'HARD' };
    const generatedQ = {
      ...slot,
      content: 'Tìm giá trị của $x$ biết $2x = 6$.',
      explanation: 'Chia cả hai vế cho 2 được $x = 3$.',
      shortAnswer: { mode: 'NUMERIC', instructions: 'Nhập số chính xác.', acceptedAnswers: ['3'], tolerance: 0 }
    };
    const reviewPayload = {
      reviews: [{ ...slot, grade: 12, valid: true, solution: 'x = 3', answer: { response: { shortAnswer: '3' } } }]
    };
    const pool = THPT_DIAGNOSTIC_MATRICES[12].flatMap(cell =>
      Array.from({ length: cell.count }, (_, idx) => ({
        ...cell,
        id: `${cell.questionType}-${cell.difficulty}-${idx}`,
        skillId: 'skill12',
        skill: { id: 'skill12', grade: 12, title: 'Chuyên đề 12', chapter: 'Chương 12' },
        content: `Nội dung ${cell.questionType} ${cell.difficulty} ${idx}`,
        options: []
      }))
    ).filter(q => q.difficulty !== 'HARD');

    const db: any = {
      diagnosticAttempt: { findFirst: vi.fn().mockResolvedValue(null) },
      mathPracticeSession: { findFirst: vi.fn().mockResolvedValue(null) },
      studentProfile: { findUnique: vi.fn().mockResolvedValue({ grade: 12 }) },
      skillNode: { findMany: vi.fn().mockResolvedValue([pool[0].skill]) },
      question: {
        findMany: vi.fn(async () => pool),
        create: vi.fn(async ({ data }: any) => ({ ...data, id: 'created-1', skill: pool[0].skill, options: [] }))
      },
      auditLog: { create: vi.fn() },
      $queryRaw: vi.fn()
    };
    db.$transaction = vi.fn(async (fn: any) => fn(db));
    const budget: any = { reserve: vi.fn().mockResolvedValue({ id: 'diag-res' }), settle: vi.fn(), fail: vi.fn() };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            usage: { input_tokens: 50, output_tokens: 40 },
            stop_reason: 'end_turn',
            content: [{ type: 'text', text: JSON.stringify({ questions: [generatedQ] }) }]
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            usage: { input_tokens: 30, output_tokens: 20 },
            stop_reason: 'end_turn',
            content: [{ type: 'text', text: JSON.stringify(reviewPayload) }]
          }),
          { status: 200 }
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    await new DiagnosticSupplementService(db, budget).ensure('student-1', '127.0.0.1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.deepseek.com/anthropic/v1/messages');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.deepseek.com/anthropic/v1/messages');
    expect(fetchMock.mock.calls[0][1].headers['x-api-key']).toBe('sk-ds-diag-test-key-1234567890123456');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).thinking).toEqual({ type: 'disabled' });
  });

  it('routes student MathReviewService chatbot to DeepSeek and scrubs secret', async () => {
    const secret = 'custom_deepseek_token_should_be_scrubbed';
    vi.stubEnv('AI_ENABLED', 'true');
    vi.stubEnv('AI_PROVIDER', 'deepseek');
    vi.stubEnv('AI_MODEL', 'deepseek-flash');
    vi.stubEnv('DEEPSEEK_API_KEY', secret);
    vi.stubEnv('SESSION_SECRET', 'test-session-secret-at-least-32-chars');

    const db: any = {
      diagnosticAttempt: { findFirst: vi.fn().mockResolvedValue(null) },
      studentProfile: { findUnique: vi.fn().mockResolvedValue({ grade: 12 }) },
      aiRequest: {
        findFirst: vi.fn().mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn().mockResolvedValue([])
      }
    };
    const budget: any = {
      reserve: vi.fn().mockResolvedValue({ id: 'chat-res' }),
      settle: vi.fn().mockResolvedValue(0.0001),
      fail: vi.fn()
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          stop_reason: 'end_turn',
          usage: { input_tokens: 40, output_tokens: 20 },
          content: [{ type: 'text', text: `Hướng dẫn giải từng bước (không lộ ${secret}).` }]
        }),
        { headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await new MathReviewService(db, budget).feedback(
      'student-1',
      {
        reviewId: '11111111-1111-4111-8111-111111111111',
        requestId: 'req-1234567890123456',
        reason: 'Em chưa hiểu bước đạo hàm.'
      },
      '127.0.0.1',
      true,
      true
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.deepseek.com/anthropic/v1/messages');
    expect(fetchMock.mock.calls[0][1].headers['x-api-key']).toBe(secret);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).thinking).toEqual({ type: 'disabled' });
    expect(res.text).not.toContain(secret);
    expect(res.text).toContain('[đã ẩn]');
  });
});
