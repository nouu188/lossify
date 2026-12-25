import { countAnswers } from './rehearsal-answers';

describe('countAnswers', () => {
  it('counts the people who are called, and says who has not answered', () => {
    const replies = [
      { memberId: 'an', reply: 'yes' },
      { memberId: 'lan', reply: 'late' },
      { memberId: 'not on the songs any more', reply: 'no' },
    ];
    expect(countAnswers(['an', 'lan', 'mai', 'zoe'], replies)).toEqual({
      yes: 1,
      late: 1,
      no: 0,
      waiting: ['mai', 'zoe'],
    });
  });
});
