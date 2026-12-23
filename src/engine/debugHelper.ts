export interface DebugExplanation {
  titleEn: string;
  titleAr: string;
  causeEn: string;
  causeAr: string;
  suggestionEn: string;
  suggestionAr: string;
  quickFix?: string;
  quickFixLabelEn?: string;
  quickFixLabelAr?: string;
}

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

export function diagnoseMathError(
  source: string,
  errorMsg: string,
  knownVars: string[] = []
): DebugExplanation {
  const trimmed = source.trim();
  const msg = errorMsg || '';

  // 1. Unbalanced parentheses
  const openCount = (trimmed.match(/\(/g) ?? []).length;
  const closeCount = (trimmed.match(/\)/g) ?? []).length;
  if (openCount !== closeCount) {
    const diff = openCount - closeCount;
    const quickFix =
      diff > 0 ? `${trimmed}${')'.repeat(diff)}` : `${'('.repeat(-diff)}${trimmed}`;
    return {
      titleEn: 'Unbalanced Parentheses',
      titleAr: 'أقواس غير متوازنة',
      causeEn: `This line has ${openCount} opening "(" and ${closeCount} closing ")".`,
      causeAr: `يحتوي هذا السطر على ${openCount} قوس فتح "(" و ${closeCount} قوس إغلاق ")".`,
      suggestionEn: 'Every opening parenthesis must have a matching closing parenthesis.',
      suggestionAr: 'يجب أن يقابل كل قوس مفتوح قوس إغلاق مطابق.',
      quickFix,
      quickFixLabelEn: 'Balance parentheses',
      quickFixLabelAr: 'موازنة الأقواس تلقائيًا',
    };
  }

  // 2. Division by zero
  if (/division by zero|zero polynomial|divide by zero/i.test(msg)) {
    return {
      titleEn: 'Division by Zero',
      titleAr: 'القسمة على صفر',
      causeEn: 'The denominator evaluates to zero, which is undefined in mathematics.',
      causeAr: 'المقام يساوي صفرًا، والقسمة على صفر غير معرّفة رياضيًا.',
      suggestionEn: 'Change the denominator to a non-zero number or polynomial.',
      suggestionAr: 'غيّر قيمة المقام لتصبح عددًا أو كثير حدود غير صفري.',
    };
  }

  // 3. Undefined symbol / variable typo
  const undefMatch = msg.match(/Undefined symbol\s+([^\s]+)/i);
  if (undefMatch) {
    const sym = undefMatch[1];
    let closest = '';
    let bestDist = Infinity;
    for (const v of knownVars) {
      const d = levenshtein(sym.toLowerCase(), v.toLowerCase());
      if (d < bestDist && d <= 2 && v !== sym) {
        bestDist = d;
        closest = v;
      }
    }
    return {
      titleEn: `Undefined Variable or Function: "${sym}"`,
      titleAr: `متغير أو دالة غير معرّفة: "${sym}"`,
      causeEn: `"${sym}" has not been assigned a value yet in this worksheet.`,
      causeAr: `الرمز "${sym}" لم يتم تعريفه أو إسناد قيمة له في هذه الورقة بعد.`,
      suggestionEn: closest
        ? `Did you mean "${closest}"? Or define "${sym} = ..." on a line above.`
        : `Define "${sym} = 1" above this line, or use solve to find it as an unknown.`,
      suggestionAr: closest
        ? `هل تقصد "${closest}"؟ أو قم بتعريف "${sym} = ..." في سطر أعلى.`
        : `عرّف "${sym} = 1" في سطر أعلى، أو استخدم أمر الحل لإيجاد قيمته.`,
      quickFix: closest ? trimmed.replace(sym, closest) : undefined,
      quickFixLabelEn: closest ? `Replace with "${closest}"` : undefined,
      quickFixLabelAr: closest ? `استبدال بـ "${closest}"` : undefined,
    };
  }

  // 4. Unit conversion incompatibility
  if (/units do not match|unexpected unit/i.test(msg)) {
    return {
      titleEn: 'Incompatible Physical Units',
      titleAr: 'وحدات فيزيائية غير متوافقة',
      causeEn: 'You are trying to add, subtract, or convert between different physical dimensions (e.g., meters and seconds).',
      causeAr: 'تحاول جمع أو طرح أو تحويل وحدات من أبعاد فيزيائية مختلفة (مثل الطول مع الزمن).',
      suggestionEn: 'Check that both sides share the same dimension (e.g., km/h to m/s, J to kJ, N to kN).',
      suggestionAr: 'تأكد أن الوحدتين من نفس البعد الفيزيائي (مثل km/h إلى m/s أو J إلى kJ).',
    };
  }

  // 5. Matrix dimension mismatch
  if (/dimension mismatch|square matrix|singular/i.test(msg)) {
    return {
      titleEn: 'Matrix Dimension or Determinant Error',
      titleAr: 'خطأ في أبعاد المصفوفة أو المحدد',
      causeEn: 'Matrix operations require matching dimensions (or a square invertible matrix for det/inv).',
      causeAr: 'تتطلب عمليات المصفوفات توافق الأبعاد (أو مصفوفة مربعة غير مفردة للمحدد والمعكوس).',
      suggestionEn: 'Verify row lengths separated by ";" and column entries separated by ",".',
      suggestionAr: 'تحقق من تساوي عدد العناصر في كل صف مفصول بـ ";" والأعمدة بـ ",".',
    };
  }

  // 6. Equation must contain exactly one "="
  if (/exactly one "="/i.test(msg)) {
    return {
      titleEn: 'Invalid Equation Format',
      titleAr: 'صيغة معادلة غير صحيحة',
      causeEn: 'An equation to solve must have exactly one "=" separating the left and right sides.',
      causeAr: 'يجب أن تحتوي المعادلة على علامة "=" واحدة فقط تفصل بين الطرفين.',
      suggestionEn: 'Write equations like: solve 2*x + 5 = 11.',
      suggestionAr: 'اكتب المعادلة مثل: حل 2*س + 5 = 11.',
    };
  }

  // 7. Invalid base digit
  if (/base/i.test(msg)) {
    return {
      titleEn: 'Invalid Number Base',
      titleAr: 'أساس عددي غير صالح',
      causeEn: 'Number bases must be between 2 and 36, and every digit must be smaller than the base.',
      causeAr: 'يجب أن يكون الأساس بين 2 و 36 وأن تكون كل خانة أصغر من قيمة الأساس.',
      suggestionEn: 'Example: base(255, 2) for binary or base(FF, 10, 16) for hex to decimal.',
      suggestionAr: 'مثال: تحويل_أساس(255, 2) للنظام الثنائي أو base(FF, 10, 16) من ست عشري لعشري.',
    };
  }

  // 8. Implicit syntax error (e.g. missing * between 2(x) or invalid char)
  if (/Unexpected|Syntax error|Value expected/i.test(msg)) {
    const fixedMul = trimmed.replace(/(\d)\(/g, '$1*(').replace(/\)(\d|\()/g, ')*$1');
    const canFix = fixedMul !== trimmed;
    return {
      titleEn: 'Syntax Error',
      titleAr: 'خطأ في الصياغة',
      causeEn: msg || 'The parser could not understand the structure of this expression.',
      causeAr: `تعذر فهم صياغة هذا التعبير: ${msg}`,
      suggestionEn: 'Check operators (+, -, *, /, ^), commas between arguments, and balanced brackets.',
      suggestionAr: 'تحقق من العلامات (+، -، *، /، ^) والفواصل بين المعاملات والأقواس.',
      quickFix: canFix ? fixedMul : undefined,
      quickFixLabelEn: canFix ? 'Insert missing multiplication "*"' : undefined,
      quickFixLabelAr: canFix ? 'إضافة علامة الضرب الناقصة "*"' : undefined,
    };
  }

  // Generic fallback
  return {
    titleEn: 'Evaluation Error',
    titleAr: 'خطأ في التقييم',
    causeEn: msg || 'An unexpected error occurred while evaluating this line.',
    causeAr: msg || 'حدث خطأ غير متوقع أثناء تقييم هذا السطر.',
    suggestionEn: 'Review the expression syntax or click (x) to insert a valid template.',
    suggestionAr: 'راجع صياغة التعبير أو اضغط على (x) لإدراج قالب جاهز صحيح.',
  };
}
