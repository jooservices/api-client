import { describe, expect, it } from 'vitest';
import { beautifyJson, removeComments, validateJson } from './index.js';

describe('JSON validation', () => {
  it.each(['{}', '[]', '"text"', '12', '-1.5e+3', 'true', 'null', '{"a": [1, 2, {"b": null}], "c": "d"}', '  [ ]  '])(
    'Given %s, when validated, then it is valid',
    (text) => {
      expect(validateJson(text, false)).toBeUndefined();
    },
  );

  const invalid: [string, string, number, number][] = [
    ['', 'The body is empty.', 1, 1],
    ['{"a":}', 'Expected a value but found "}".', 1, 6],
    ['{"a" 1}', 'Expected ":" but found "1".', 1, 6],
    ['{a: 1}', '"a" is not a valid value.', 1, 2],
    ['{1: 2}', 'Expected a property name but found "1".', 1, 2],
    ['[1 2]', 'Expected "," or the end of the array but found "2".', 1, 4],
    ['{"a": 1 "b": 2}', 'Expected "," or the end of the object but found a string.', 1, 9],
    ['[1,', 'The JSON ends before it is complete.', 1, 3],
    ['{"a": 1', 'The JSON ends before it is complete.', 1, 7],
    ['1 2', 'Unexpected "2" after the end of the value.', 1, 3],
    ['01', '"01" is not a valid value.', 1, 1],
    ['[1,]', 'Expected a value but found "]".', 1, 4],
    ['{"a": 1,}', 'Expected a property name but found "}".', 1, 9],
    ['"open', 'The string is not closed.', 1, 1],
    ['{\n  "a": @\n}', 'Unexpected character "@".', 2, 8],
    [':', 'Expected a value but found ":".', 1, 1],
    ['{,}', 'Expected a property name but found ",".', 1, 2],
  ];
  it.each(invalid)(
    'Given %j, when validated, then it reports "%s" at line %i column %i',
    (text, message, line, column) => {
      expect(validateJson(text, false)).toEqual({ message, line, column });
    },
  );

  it('Given a string with an escaped quote, when validated, then the escape does not end the string', () => {
    expect(validateJson('{"a": "say \\"hi\\""}', false)).toBeUndefined();
  });

  it('Given comments, when comments are not allowed, then the first comment is reported; when allowed, the text is valid', () => {
    const text = '// note\n{"a": 1 /* inline */}';
    expect(validateJson(text, false)).toEqual({ message: 'Comments are not allowed in JSON.', line: 1, column: 1 });
    expect(validateJson(text, true)).toBeUndefined();
  });

  it('Given a comment that is not closed, when comments are allowed, then it is reported', () => {
    expect(validateJson('{} /* open', true)).toEqual({ message: 'The comment is not closed.', line: 1, column: 4 });
  });

  it('Given a document nested 20000 levels deep, when validated, then no stack overflow happens', () => {
    const depth = 20_000;
    expect(validateJson('['.repeat(depth) + ']'.repeat(depth), false)).toBeUndefined();
  });
});

describe('JSON beautify', () => {
  it('Given compact JSON, when beautified, then it is indented with two spaces', () => {
    const result = beautifyJson('{"a":[1,2,{"b":null}],"c":"d","e":{},"f":[]}', false);
    expect(result).toEqual({
      text: [
        '{',
        '  "a": [',
        '    1,',
        '    2,',
        '    {',
        '      "b": null',
        '    }',
        '  ],',
        '  "c": "d",',
        '  "e": {},',
        '  "f": []',
        '}',
      ].join('\n'),
    });
  });

  it('Given invalid JSON, when beautified, then the problem is returned and nothing is changed', () => {
    expect(beautifyJson('{"a":', false)).toEqual({
      problem: { message: 'The JSON ends before it is complete.', line: 1, column: 5 },
    });
    expect(beautifyJson('// x\n{}', false)).toEqual({
      problem: { message: 'Comments are not allowed in JSON.', line: 1, column: 1 },
    });
  });

  it('Given comments, when beautified with comments allowed, then they are kept on their lines', () => {
    const text = '// head\n{"a":1, // trailing\n/* block */ "b":[2]}';
    const result = beautifyJson(text, true);
    expect(result).toEqual({
      text: ['// head', '{', '  "a": 1,', '  // trailing', '  /* block */', '  "b": [', '    2', '  ]', '}'].join('\n'),
    });
  });

  it('Given a line comment after the last value on its line, when beautified, then it stays on that line; a block comment there moves to its own line', () => {
    expect(beautifyJson('{"a":1 // end\n}', true)).toEqual({ text: ['{', '  "a": 1 // end', '}'].join('\n') });
    expect(beautifyJson('{"a":1 /* end */}', true)).toEqual({ text: ['{', '  "a": 1', '  /* end */', '}'].join('\n') });
  });

  it('Given an empty object that holds only a comment, when beautified, then the comment is inside and the braces close below', () => {
    expect(beautifyJson('{/* nothing */}', true)).toEqual({ text: ['{', '  /* nothing */', '}'].join('\n') });
  });

  it('Given a beautified text, when beautified again, then it does not change', () => {
    const once = beautifyJson('{"a":[1,{"b":2}],"c":3}', false);
    if (!('text' in once)) throw new Error('The text should be valid.');
    expect(beautifyJson(once.text, false)).toEqual(once);
  });
});

describe('comment removal', () => {
  it('Given text with comments, when removed, then the JSON can be read by a parser without comments', () => {
    expect(JSON.parse(removeComments('{"a": 1, // one\n "b": "x // not a comment" /* two */}'))).toEqual({
      a: 1,
      b: 'x // not a comment',
    });
  });

  it('Given text that cannot be read, when removed, then it is returned as it is', () => {
    expect(removeComments('{"a": @}')).toBe('{"a": @}');
  });
});
