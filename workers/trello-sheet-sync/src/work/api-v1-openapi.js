// The OpenAPI schema of the public API (api-v1.js), served at /<app>/api/v1/openapi.json.
// Written for ChatGPT Actions: OpenAPI 3.1, one operationId per route, short descriptions (the GPT reads them to
// decide which call to make, so they say when to use each one), and the server URL of the app that served it.

const TASK = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    description: { type: 'string', description: 'Markdown. Cut to 280 characters in lists; full in getTask.' },
    list: { type: 'string', description: 'Name of the list (column) the task is in.' },
    listId: { type: 'string' },
    status: { type: 'string', description: 'Blue List status derived from the list, e.g. "🔵 En cours".' },
    done: { type: 'boolean' },
    archived: { type: 'boolean' },
    due: { type: ['string', 'null'], format: 'date-time' },
    start: { type: ['string', 'null'], format: 'date-time' },
    labels: { type: 'array', items: { type: 'string' } },
    members: { type: 'array', items: { type: 'string' } },
    updatedAt: { type: ['string', 'null'] },
    url: { type: 'string' },
    blueList: { type: 'object', description: 'Raw Blue List data of the card (priority inputs, completion, project...). Only in getTask.', additionalProperties: true },
  },
};

export const WRITE_FIELDS = {
  name: { type: 'string' },
  description: { type: 'string', description: 'Replaces the whole description (markdown).' },
  list: { type: 'string', description: 'List name (accents and case ignored) or id. Moving to another list changes the status.' },
  due: { type: ['string', 'null'], description: 'ISO date-time or YYYY-MM-DD; null clears it.' },
  start: { type: ['string', 'null'], description: 'ISO date-time or YYYY-MM-DD; null clears it.' },
  labels: { type: 'array', items: { type: 'string' }, description: 'Label names; replaces all labels. Unknown names are reported in warnings.' },
  top: { type: 'boolean', description: 'Put the task at the top of its list.' },
};

/** The extra fields of a change (updateTask in the schema, update_task in MCP). */
export const UPDATE_FIELDS = {
  ...WRITE_FIELDS,
  appendNote: { type: 'string', description: 'Text added at the end of the description, after a blank line.' },
  done: { type: 'boolean' },
  archived: { type: 'boolean' },
  addLabels: { type: 'array', items: { type: 'string' } },
  removeLabels: { type: 'array', items: { type: 'string' } },
};

const RESULT = {
  type: 'object',
  properties: { task: TASK, warnings: { type: 'array', items: { type: 'string' } } },
};

const ERROR = { description: 'Error', content: { 'application/json': { schema: { type: 'object', properties: { error: { type: 'string' } } } } } };

const json = (schema) => ({ 'application/json': { schema } });

/** The schema for one app; `server` is the absolute /<app>/api/v1 URL the GPT will call. */
export function openApiSpec({ server, app }) {
  const where = app === 'life' ? 'the personal (home) board' : app === 'work' ? 'the work board' : 'the user’s board';
  return {
    openapi: '3.1.0',
    info: {
      title: 'Blue List',
      version: '1.0.0',
      description: `Read and update the tasks of ${where} in Blue List, a task app that decides what to do first. Tasks live in lists (columns); the list gives the status. Prefer searchTasks before creating, to avoid duplicates. Dates are ISO 8601; the user is in Québec (America/Toronto).`,
    },
    servers: [{ url: server }],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } },
      schemas: { Task: TASK },
    },
    security: [{ bearerAuth: [] }],
    paths: {
      '/board': {
        get: {
          operationId: 'getBoard',
          summary: 'Lists, labels and members of the board',
          description: 'Call first to learn the list names (statuses) and label names before creating or moving tasks.',
          responses: {
            200: {
              description: 'The board',
              content: json({
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  name: { type: 'string' },
                  lists: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, status: { type: 'string' }, openTasks: { type: 'integer' } } } },
                  labels: { type: 'array', items: { type: 'string' } },
                  members: { type: 'array', items: { type: 'string' } },
                },
              }),
            },
            401: ERROR,
          },
        },
      },
      '/tasks': {
        get: {
          operationId: 'searchTasks',
          summary: 'List or search open tasks',
          description: 'Open (not archived) tasks, soonest due first. Combine filters. Use done=false for what is left to do.',
          parameters: [
            { name: 'q', in: 'query', required: false, schema: { type: 'string' }, description: 'Words that must all appear in the name or description (accents ignored).' },
            { name: 'list', in: 'query', required: false, schema: { type: 'string' }, description: 'List name or id.' },
            { name: 'label', in: 'query', required: false, schema: { type: 'string' }, description: 'Label name.' },
            { name: 'done', in: 'query', required: false, schema: { type: 'string', enum: ['true', 'false'] } },
            { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
          ],
          responses: {
            200: { description: 'Matching tasks', content: json({ type: 'object', properties: { total: { type: 'integer' }, tasks: { type: 'array', items: TASK } } }) },
            401: ERROR,
          },
        },
        post: {
          operationId: 'createTask',
          summary: 'Create a task',
          description: 'Creates a task. Without list, it goes to the Inbox (or the first list).',
          requestBody: { required: true, content: json({ type: 'object', required: ['name'], properties: WRITE_FIELDS }) },
          responses: { 201: { description: 'Created', content: json(RESULT) }, 400: ERROR, 401: ERROR },
        },
      },
      '/tasks/{id}': {
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        get: {
          operationId: 'getTask',
          summary: 'One task in full',
          description: 'The full description and the Blue List data (priority, completion, subtasks...) of one task.',
          responses: { 200: { description: 'The task', content: json(RESULT) }, 401: ERROR, 404: ERROR },
        },
        patch: {
          operationId: 'updateTask',
          summary: 'Change a task',
          description: 'Send only the fields to change. done=true marks it complete; archived=true hides it (can be undone in the app). appendNote adds a paragraph to the description.',
          requestBody: {
            required: true,
            content: json({
              type: 'object',
              properties: {
                ...UPDATE_FIELDS,
              },
            }),
          },
          responses: { 200: { description: 'Updated', content: json(RESULT) }, 400: ERROR, 401: ERROR, 404: ERROR },
        },
      },
    },
  };
}
