import { describe, expect, it } from 'vitest';
import { jsonPathOf } from './index.js';

describe('jsonPathOf', () => {
  it('Given no segment, when the path is built, then it is the root', () => {
    expect(jsonPathOf([])).toBe('$');
  });

  it('Given plain keys and array indices, when the path is built, then dot notation and [n] are used', () => {
    expect(jsonPathOf(['store', 'book', 0, 'title'])).toBe('$.store.book[0].title');
    expect(jsonPathOf(['_id', '$ref', 'a1'])).toBe('$._id.$ref.a1');
  });

  it('Given keys with spaces, dots, dashes, a leading digit or nothing, when the path is built, then quoted brackets are used', () => {
    expect(jsonPathOf(['first name'])).toBe("$['first name']");
    expect(jsonPathOf(['a.b', 'c-d', '1st', ''])).toBe("$['a.b']['c-d']['1st']['']");
  });

  it('Given keys with quotes and backslashes, when the path is built, then they are escaped', () => {
    expect(jsonPathOf(["it's", 'back\\slash'])).toBe("$['it\\'s']['back\\\\slash']");
  });

  it('Given an index after a quoted key, when the path is built, then both forms mix', () => {
    expect(jsonPathOf(['my list', 2, 'x y', 10])).toBe("$['my list'][2]['x y'][10]");
  });
});
