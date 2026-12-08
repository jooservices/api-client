import { describe, expect, it } from 'vitest';
import { CurlSyntaxError, detectStyle, tokenize } from './curl/tokenize.js';

describe('detectStyle', () => {
  it('reads ^" and a ^ at a line end as Windows CMD', () => {
    expect(detectStyle('curl ^"https://a.test^"')).toBe('cmd');
    expect(detectStyle('curl https://a.test ^\n -H x')).toBe('cmd');
    expect(detectStyle('curl https://a.test ^')).toBe('cmd');
  });

  it('reads everything else as Bash', () => {
    expect(detectStyle(`curl 'https://a.test' -H "x: ^y"`)).toBe('bash');
  });
});

describe('tokenize, Bash', () => {
  it('splits on any white space and drops empty runs', () => {
    expect(tokenize('curl   -s\t\n https://a.test  ')).toEqual(['curl', '-s', 'https://a.test']);
  });

  it('keeps single-quoted text literally, backslashes included', () => {
    expect(tokenize(`curl 'a b\\n "c"'`)).toEqual(['curl', 'a b\\n "c"']);
  });

  it('keeps an empty quoted word', () => {
    expect(tokenize(`curl '' ""`)).toEqual(['curl', '', '']);
  });

  it('joins pieces written next to each other', () => {
    expect(tokenize(`curl a'b c'"d e"f`)).toEqual(['curl', 'ab cd ef']);
  });

  it('reads the escapes a double-quoted string allows and keeps other backslashes', () => {
    expect(tokenize('curl "a\\"b\\\\c\\$d\\`e\\x"')).toEqual(['curl', 'a"b\\c$d`e\\x']);
  });

  it('joins lines at a backslash line break, in double quotes and outside them', () => {
    expect(tokenize('curl a \\\n  b "c\\\nd" e\\\r\nf')).toEqual(['curl', 'a', 'b', 'cd', 'ef']);
  });

  it('keeps a carriage return that is not part of a line break and a backslash at the end of a string', () => {
    expect(tokenize('curl a\\\rb')).toEqual(['curl', 'a\rb']);
    expect(() => tokenize('curl "a\\')).toThrow(CurlSyntaxError);
  });

  it('lets a backslash outside quotes escape the next character', () => {
    expect(tokenize(String.raw`curl a\ b \'`)).toEqual(['curl', 'a b', "'"]);
  });

  it("reads $'...' strings with the C escapes", () => {
    expect(tokenize(String.raw`curl $'a\nb\tc\\d\'e\"f\x41é\U0001F600\101\0g\q'`)).toEqual([
      'curl',
      'a\nb\tc\\d\'e"fAé😀A\u0000g\\q',
    ]);
  });

  it("reads \\u escapes of $'...' strings", () => {
    expect(tokenize("curl $'\\u00e9'")).toEqual(['curl', 'é']);
  });

  it('keeps a \\x without digits as nothing', () => {
    expect(tokenize(String.raw`curl $'a\xzb'`)).toEqual(['curl', 'azb']);
  });

  it("keeps a $ that does not open a $'...' string", () => {
    expect(tokenize('curl $HOME a$')).toEqual(['curl', '$HOME', 'a$']);
  });

  it('throws on a quote that is not closed', () => {
    expect(() => tokenize(`curl 'abc`)).toThrow(CurlSyntaxError);
    expect(() => tokenize('curl "abc')).toThrow('A quote is not closed.');
    expect(() => tokenize(`curl $'abc`)).toThrow(CurlSyntaxError);
  });
});

describe('tokenize, Windows CMD', () => {
  it('reads the command Chrome copies for cmd', () => {
    const text = [
      'curl ^"https://a.test/x?y=1^" ^',
      '  -H ^"accept: application/json^" ^',
      '  --data-raw ^"^{^\\^"name^\\^":^\\^"Ada^\\^"^}^" ^',
      '  --compressed',
    ].join('\n');
    expect(tokenize(text)).toEqual([
      'curl',
      'https://a.test/x?y=1',
      '-H',
      'accept: application/json',
      '--data-raw',
      '{"name":"Ada"}',
      '--compressed',
    ]);
  });

  it('reads \\" that starts a word outside quotes', () => {
    expect(tokenize('curl ^"a^" \\"b')).toEqual(['curl', 'a', '"b']);
  });

  it('drops a ^ at the very end of the text', () => {
    expect(tokenize('curl a ^')).toEqual(['curl', 'a']);
  });

  it('keeps white space inside double quotes and an empty quoted word', () => {
    expect(tokenize('curl ^"a b^" ^"^"')).toEqual(['curl', 'a b', '']);
  });

  it('reads \\" as a literal quote', () => {
    expect(tokenize('curl ^"a\\"b^"')).toEqual(['curl', 'a"b']);
  });

  it('throws on a quote that is not closed', () => {
    expect(() => tokenize('curl ^"abc')).toThrow(CurlSyntaxError);
  });
});
