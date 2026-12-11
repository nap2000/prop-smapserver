/*
This file is part of SMAP.

SMAP is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

SMAP is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

*/

"use strict";

import $ from "jquery";
import localise from "localise";
import { getLoggedInUser, setupUserProfile, downloadFile, addHourglass, removeHourglass } from "common";

/*
 * The codebook of a survey: each question that holds data with its label, type, choices and rules.
 *
 * Labels, choices and expressions are written by survey authors, so nothing from the server is put
 * into the page as markup.  Every value goes in through .text().
 */

var gSurveyId;
var gLanguage;
var gCodebook;
var gFrequencies;		// Loaded when the frequencies switch is first turned on, they do not depend on the language
var gBundle = false;	// The codebook of the whole bundle the survey is in
var gTz = getTimezone();

$(document).ready(function() {

	setupUserProfile();
	localise.setlang();

	var params = new URLSearchParams(window.location.search);
	gSurveyId = parseInt(params.get('id'), 10);
	gLanguage = params.get('lang') || '';
	gBundle = params.get('bundle') === 'true';
	$('#cb_scope').val(gBundle ? 'bundle' : 'survey');

	getLoggedInUser(undefined, false, false, undefined, false, true);

	if(!(gSurveyId > 0)) {
		showError(localise.set["cbk_no_survey"] || 'No survey');
		return;
	}

	$('#cb_language').on('change', function() {
		gLanguage = $(this).val();
		updateUrl();
		load();
	});

	$('#cb_scope').on('change', function() {
		gBundle = $(this).val() === 'bundle';
		gFrequencies = undefined;		// The bundle has more questions to count
		updateUrl();
		load();
		if($('#cb_freq').prop('checked')) {
			loadFrequencies();
		}
	});

	$('#cb_freq').on('change', function() {
		if($(this).prop('checked')) {
			loadFrequencies();
		} else {
			clearFrequencies();
		}
	});

	$('#cb_search').on('input', function() {
		filter($(this).val());
	});

	$('#cb_pdf').on('click', function() {
		var url = "/surveyKPI/codebook/" + gSurveyId + "/pdf?" + query();
		if($('#cb_orientation').val() === 'landscape') {
			url += "&landscape=true";
		}
		if($('#cb_freq').prop('checked')) {
			url += "&frequencies=true";
		}
		downloadFile(url);
	});

	$('.cb_export').on('click', function() {
		var standard = $(this).data('standard');
		var url = "/surveyKPI/codebook/" + gSurveyId + "/export?standard=" + encodeURIComponent(standard) + "&" + query();
		if(standard === 'ddi' && $('#cb_freq').prop('checked')) {
			url += "&frequencies=true";		// The Data Package has no place for them
		}
		downloadFile(url);
	});

	load();
});

function query() {
	var q = "tz=" + encodeURIComponent(gTz);
	if(gLanguage) {
		q += "&language=" + encodeURIComponent(gLanguage);
	}
	if(gBundle) {
		q += "&bundle=true";
	}
	return q;
}

function getTimezone() {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
	} catch (e) {
		return 'UTC';
	}
}

function updateUrl() {
	var params = new URLSearchParams(window.location.search);
	params.set('lang', gLanguage);
	if(gBundle) {
		params.set('bundle', 'true');
	} else {
		params.delete('bundle');
	}
	window.history.replaceState(null, '', window.location.pathname + '?' + params.toString());
}

function load() {
	addHourglass();
	$.ajax({
		url: "/surveyKPI/codebook/" + gSurveyId + "?" + query(),
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			gCodebook = data;
			gLanguage = data.language || '';
			show(data);
		},
		error: function(xhr) {
			removeHourglass();
			if(xhr.status === 403 || xhr.status === 404) {
				showError(localise.set["cbk_no_survey"] || 'Survey not found');
			} else {
				showError(localise.set["c_error"] || 'Error');
			}
		}
	});
}

function showError(msg) {
	$('#cb_content').addClass('d-none');
	$('#cb_error').text(msg).removeClass('d-none');
}

/*
 * ------------------------------------------------------------------------------------------
 * Render
 */
function show(cb) {

	$('#cb_error').addClass('d-none');
	var name = cb.bundle ? (localise.set["cbk_bundle"] || 'Bundle') + ' ' + cb.bundleName : cb.surveyName;
	document.title = (localise.set["ft_codebook"] || 'Codebook') + ': ' + name;
	$('#cb_title').text((localise.set["ft_codebook"] || 'Codebook') + ': ' + name);
	$('#cb_scope_group').toggleClass('d-none', !cb.inBundle && !cb.bundle);
	gBundleSize = cb.bundle && cb.bundleSurveys ? cb.bundleSurveys.length : 0;

	var bundleNote = '';
	if(cb.bundle) {
		bundleNote = localise.set["cbk_bundle_note"] || '';
		if(cb.bundleOmitted > 0) {
			bundleNote += ' ' + (localise.set["cbk_omitted"] || '').replace('%s1', cb.bundleOmitted);
		}
	}
	$('#cb_bundle_note').text(bundleNote).toggleClass('d-none', !bundleNote);

	// Language select
	var $lang = $('#cb_language').empty();
	(cb.languages || []).forEach(function(l) {
		$lang.append($('<option>').val(l).text(l));
	});
	$lang.val(cb.language);

	// Study details
	var $study = $('#cb_study').empty();
	if(cb.bundle) {
		studyRow($study, "cbk_bundle", cb.bundleName);
		studyRow($study, "cbk_bundle_surveys", (cb.bundleSurveys || []).join(', '));
	} else {
		studyRow($study, "cbk_survey", cb.surveyName);
		studyRow($study, "cbk_ident", cb.surveyIdent);
		studyRow($study, "cbk_version", cb.version);
	}
	studyRow($study, "cbk_project", cb.project);
	studyRow($study, "cbk_language", cb.language);
	studyRow($study, "cbk_languages", (cb.languages || []).join(', '));
	studyRow($study, "cbk_count", cb.variableCount);
	studyRow($study, "cbk_generated", cb.generated);
	studyRow($study, "cbk_by", cb.generatedBy);

	// Contents and sections
	var $toc = $('#cb_toc').empty();
	var $sections = $('#cb_sections').empty();
	var idx = 0;

	if(cb.meta && cb.meta.length > 0) {
		addSection($toc, $sections, 'cb_s' + idx++, localise.set["cbk_meta"] || 'Metadata', null, cb.meta,
			cb.forms && cb.forms.length > 0 ? cb.forms[0].name : '');
	}
	(cb.forms || []).forEach(function(f) {
		var heading;
		if(f.repeatName) {
			heading = (localise.set["cbk_repeat"] || 'Repeat') + ': '
				+ (f.repeatLabel ? f.repeatLabel + ' (' + f.repeatName + ')' : f.repeatName);
		} else {
			heading = (localise.set["cbk_form"] || 'Form') + ': ' + f.name;
		}
		addSection($toc, $sections, 'cb_s' + idx++, heading, f, f.variables, f.name);
	});

	$('#cb_content').removeClass('d-none');
	if($('#cb_freq').prop('checked') && gFrequencies) {
		applyFrequencies(gFrequencies);
	}
	filter($('#cb_search').val());
}

function studyRow($tbody, key, value) {
	$tbody.append($('<tr>')
		.append($('<th>').text(localise.set[key] || key))
		.append($('<td dir="auto">').text(value === undefined || value === null ? '' : value)));
}

function addSection($toc, $sections, id, heading, form, variables, formName) {

	$toc.append($('<li>').append($('<a>').attr('href', '#' + id).attr('dir', 'auto').text(heading)));

	var $section = $('<section class="cb-section">').attr('id', id).attr('data-form', formName || '');
	if(form) {
		$section.addClass('cb-form-section');		// Where the record or row count goes
	}
	$section.append($('<h2 dir="auto">').text(heading));

	if(form && form.repeatName) {
		var info = (localise.set["cbk_in_form"] || 'In form') + ': ' + form.parentForm;
		if(form.repeatCount) {
			info += '    ' + (localise.set["cbk_repeat_count"] || 'Repeat count') + ': ' + form.repeatCount;
		}
		if(form.repeatRelevance) {
			info += '    ' + (localise.set["cbk_relevance"] || 'Shown when') + ': ' + form.repeatRelevance;
		}
		$section.append($('<div class="cb-repeat-info">').text(info));
	}
	if(form && form.surveys && form.surveys.length < gBundleSize) {
		$section.append($('<div class="cb-repeat-info">').text((localise.set["cbk_in_surveys"] || 'In') + ': ' + form.surveys.join(', ')));
	}

	if(variables && variables.length > 0) {
		var $table = $('<table class="table table-sm table-bordered cb-table">');
		var $hr = $('<tr>');
		["cbk_no", "cbk_variable", "cbk_question", "cbk_values", "cbk_rules"].forEach(function(k) {
			$hr.append($('<th>').text(localise.set[k] || k));
		});
		$table.append($('<thead>').append($hr));

		var $tbody = $('<tbody>');
		var lastGroup = null;
		variables.forEach(function(v) {
			if(v.group && v.group !== lastGroup) {
				$tbody.append($('<tr class="cb-group">').append(
					$('<td colspan="5" dir="auto">').text((localise.set["cbk_group"] || 'Group') + ': ' + v.group)));
			}
			lastGroup = v.group;
			$tbody.append(variableRow(v));
		});
		$table.append($tbody);
		$section.append($('<div class="table-responsive">').append($table));
	}

	$sections.append($section);
}

function variableRow(v) {
	var $tr = $('<tr class="cb-var">').data('search', searchText(v)).attr('data-name', v.name);

	$tr.append($('<td>').text(v.number));

	$tr.append($('<td>')
		.append($('<span class="cb-name">').text(v.name))
		.append($('<span class="cb-sub cb-code">').text(v.type + (v.listName ? ' (' + v.listName + ')' : ''))));

	var $q = $('<td dir="auto">').append($('<span>').text(v.label || ''));
	if(v.hint) {
		$q.append($('<span class="cb-sub">').text(v.hint));
	}
	if(v.hidden) {
		$q.append($('<span class="cb-sub">').text(localise.set["cbk_hidden"] || ''));
	}
	bundleLines(v).forEach(function(line) {
		$q.append($('<span class="cb-sub cb-bundle">').text(line));
	});
	$tr.append($q);

	var $values = $('<td>');
	if(v.choices) {
		if(v.choices.length === 0) {
			$values.append($('<span class="cb-sub">').text(localise.set["cbk_no_choices"] || 'No choices'));
		} else {
			var $ul = $('<ul class="cb-choices">');
			v.choices.forEach(function(c) {
				$ul.append($('<li>').attr('data-value', c.value)
					.append($('<span class="cb-code">').text(c.value))
					.append(document.createTextNode(' = '))
					.append($('<span dir="auto">').text(c.label || ''))
					.append(c.surveys ? $('<span class="cb-sub cb-bundle">').text((localise.set["cbk_only_in"] || 'Only in') + ': ' + c.surveys.join(', ')) : null)
					.append(c.otherLabels ? $('<span class="cb-sub cb-bundle">').text((localise.set["cbk_also_label"] || 'Also labelled') + ': ' + c.otherLabels.join('; ')) : null));
			});
			$values.append($ul);
		}
	} else if(v.choicesSource) {
		$values.append($('<span class="cb-sub">').text((localise.set["cbk_choices_from"] || 'Choices from') + ': ' + v.choicesSource));
	} else if(v.format) {
		$values.append($('<span>').text(v.format));
	}
	if(v.type === 'select_multiple') {
		$values.append($('<span class="cb-sub">').text(localise.set["cbk_multiple"] || ''));
	}
	$tr.append($values);

	var $rules = $('<td>');
	addRule($rules, "cbk_required", v.required);
	addRule($rules, "cbk_relevance", v.relevance);
	addRule($rules, "cbk_constraint", v.constraint);
	if(v.constraint) {
		addRule($rules, "cbk_constraint_msg", v.constraintMessage, true);
	}
	addRule($rules, "cbk_calculation", v.calculation);
	addRule($rules, "cbk_default", v.defaultValue);
	addRule($rules, "cbk_readonly", v.readOnly);
	addRule($rules, "cbk_choice_filter", v.choiceFilter);
	addRule($rules, "cbk_pii", v.pii);
	$tr.append($rules);

	return $tr;
}

var gBundleSize = 0;

/*
 * In a bundle codebook, the surveys that include a question when not all do, and how it differs in some of them
 */
var DIFFERENCE_KEYS = {
	label: "cbk_label", hint: "cbk_hint", type: "cbk_type", required: "cbk_required", relevance: "cbk_relevance",
	constraint: "cbk_constraint", constraintMessage: "cbk_constraint_msg", calculation: "cbk_calculation",
	defaultValue: "cbk_default", readOnly: "cbk_readonly", choiceFilter: "cbk_choice_filter",
	choicesSource: "cbk_choices_from", pii: "cbk_pii"
};
function bundleLines(v) {
	var lines = [];
	if(v.surveys && v.surveys.length < gBundleSize) {
		lines.push((localise.set["cbk_in_surveys"] || 'In') + ': ' + v.surveys.join(', '));
	}
	(v.variants || []).forEach(function(cv) {
		var diffs = (cv.differences || []).map(function(d) {
			var key = DIFFERENCE_KEYS[d.field] || d.field;
			return (localise.set[key] || d.field) + ' = ' + (d.value === null || d.value === undefined ? (localise.set["cbk_not_set"] || '-') : d.value);
		});
		lines.push((localise.set["cbk_differs"] || 'Differs in %s1').replace('%s1', cv.surveys.join(', ')) + ': ' + diffs.join('; '));
	});
	return lines;
}

function addRule($td, key, value, isText) {
	if(value) {
		$td.append($('<div>')
			.append($('<span class="cb-rule-label">').text((localise.set[key] || key) + ': '))
			.append($('<span>').addClass(isText ? '' : 'cb-expr').attr('dir', 'auto').text(value)));
	}
}

function searchText(v) {
	var parts = [v.name, v.label, v.hint, v.type, v.format, v.listName, v.group].concat(v.surveys || []);
	(v.choices || []).forEach(function(c) {
		parts.push(c.value, c.label);
	});
	return parts.filter(function(p) { return p; }).join(' ').toLowerCase();
}

/*
 * Show only the questions that match the search text
 */
function filter(text) {
	text = (text || '').trim().toLowerCase();
	var anyShown = false;

	$('.cb-section').each(function() {
		var $section = $(this);
		var shownInSection = 0;
		var $rows = $section.find('tbody tr');
		var $groupRow = null;
		var groupHasShown = false;

		$rows.each(function() {
			var $tr = $(this);
			if($tr.hasClass('cb-group')) {
				if($groupRow) {
					$groupRow.toggle(groupHasShown);
				}
				$groupRow = $tr;
				groupHasShown = false;
				return;
			}
			var show = text.length === 0 || ($tr.data('search') || '').indexOf(text) >= 0;
			$tr.toggle(show);
			if(show) {
				shownInSection++;
				groupHasShown = true;
			}
		});
		if($groupRow) {
			$groupRow.toggle(groupHasShown);
		}

		// Keep sections without questions, such as a repeat that only holds other repeats, when not searching
		var keep = text.length === 0 || shownInSection > 0;
		$section.toggle(keep);
		if(shownInSection > 0) {
			anyShown = true;
		}
	});

	$('#cb_no_match').toggleClass('d-none', text.length === 0 || anyShown);
}

/*
 * ------------------------------------------------------------------------------------------
 * Frequencies: counts of the answers over the records the user can see
 * Shown next to the definition and removed again when the switch is turned off
 */
function loadFrequencies() {
	$('#cb_freq_msg').addClass('d-none');
	if(gFrequencies) {
		applyFrequencies(gFrequencies);
		return;
	}
	addHourglass();
	$.ajax({
		url: "/surveyKPI/codebook/" + gSurveyId + "/frequencies?tz=" + encodeURIComponent(gTz) + (gBundle ? "&bundle=true" : ""),
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			gFrequencies = data;
			if($('#cb_freq').prop('checked')) {
				applyFrequencies(data);
			}
		},
		error: function(xhr) {
			removeHourglass();
			$('#cb_freq').prop('checked', false);
			var msg;
			if(xhr.status === 403) {
				msg = localise.set["cbk_freq_denied"];
			} else if(xhr.status === 503 && xhr.responseText) {
				msg = xhr.responseText;		// Busy or too slow, shown as text
			} else {
				msg = localise.set["c_error"];
			}
			$('#cb_freq_msg').text(msg || 'Error').removeClass('d-none');
		}
	});
}

function clearFrequencies() {
	$('.cb-freq').remove();
	$('#cb_freq_note').addClass('d-none').empty();
	$('#cb_freq_msg').addClass('d-none');
}

function applyFrequencies(fr) {
	clearFrequencies();

	// The study table and the note on what was counted
	var $study = $('#cb_study');
	freqStudyRow($study, "cbk_freq_records", count(fr.records));
	if(fr.latest) {
		freqStudyRow($study, "cbk_freq_latest", fr.latest);
	}
	if(fr.counted) {
		freqStudyRow($study, "cbk_freq_counted", fr.counted);
	}
	var note = localise.set["cbk_freq_scope"] || '';
	if(fr.smallHidden) {
		note += ' ' + (localise.set["cbk_freq_small"] || '');
	}
	if(fr.medianLeftOut) {
		note += ' ' + (localise.set["cbk_freq_no_median"] || '');
	}
	$('#cb_freq_note').text(note).removeClass('d-none');

	(fr.forms || []).forEach(function(ff) {
		// Sections are found by comparing attributes, names are never put into a selector
		var $sections = $('.cb-section').filter(function() {
			return $(this).attr('data-form') === ff.name;
		});

		$sections.filter('.cb-form-section').each(function() {
			var key = ($(this).find('.cb-repeat-info').length > 0) ? "cbk_freq_rows" : "cbk_freq_records";
			$(this).children('h2').first().after($('<div class="cb-freq cb-freq-form">')
				.text((localise.set[key] || key) + ': ' + count(ff.rows)));
		});

		(ff.variables || []).forEach(function(fv) {
			var $tr = $sections.find('tr.cb-var').filter(function() {
				return $(this).attr('data-name') === fv.name;
			}).first();
			if($tr.length > 0) {
				freqVariable($tr, fv);
			}
		});
	});
}

function freqStudyRow($tbody, key, value) {
	$tbody.append($('<tr class="cb-freq">')
		.append($('<th>').text(localise.set[key] || key))
		.append($('<td>').text(value)));
}

/*
 * The figures for one question: next to each choice, and a line under the values
 */
function freqVariable($tr, fv) {
	var $values = $tr.children('td').eq(3);
	var $stats = $('<span class="cb-freq cb-freq-stats">');

	if(fv.restricted) {
		$values.append($stats.text(localise.set["cbk_freq_restricted"] || ''));
		return;
	}

	if(fv.choices) {
		var $items = $values.find('ul.cb-choices li');
		fv.choices.forEach(function(ch) {
			var $li = $items.filter(function() {
				return $(this).attr('data-value') === ch.value;
			}).first();
			if($li.length > 0) {
				$li.append($('<span class="cb-freq cb-freq-n">').text(' ' + countPercent(ch.count, ch.percent)));
			}
		});
		if(fv.other !== undefined && fv.other !== null && fv.other !== 0) {
			$stats.append($('<span class="d-block">').text((localise.set["cbk_freq_other"] || 'Other') + ': ' + count(fv.other)));
		}
	}

	var parts = [
		(localise.set["cbk_freq_answered"] || 'Answered') + ' ' + count(fv.answered),
		(localise.set["cbk_freq_missing"] || 'Missing') + ' ' + count(fv.missing)
	];
	$stats.append($('<span class="d-block">').text(parts.join(' · ')));

	var stats = [];
	addStat(stats, "cbk_freq_min", fv.min);
	addStat(stats, "cbk_freq_max", fv.max);
	addStat(stats, "cbk_freq_mean", fv.mean);
	addStat(stats, "cbk_freq_median", fv.median);
	addStat(stats, "cbk_freq_sd", fv.sd);
	addStat(stats, "cbk_freq_first", fv.first);
	addStat(stats, "cbk_freq_last", fv.last);
	if(stats.length > 0) {
		$stats.append($('<span class="d-block">').text(stats.join(' · ')));
	}
	$values.append($stats);
}

function addStat(stats, key, value) {
	if(value !== undefined && value !== null) {
		stats.push((localise.set[key] || key) + ' ' + (typeof value === 'number' ? number(value) : value));
	}
}

/*
 * A count, with hidden small counts shown as fewer than the limit
 */
function count(n) {
	if(n === undefined || n === null) {
		return '';
	}
	if(n === -1) {
		return '<' + ((gFrequencies && gFrequencies.small) || 5);
	}
	if(n === -2) {
		return localise.set["cbk_freq_hidden"] || '-';		// Would give a small count away
	}
	return number(n);
}

function countPercent(n, percent) {
	var text = count(n);
	if(percent !== undefined && percent !== null) {
		text += ' (' + number(percent) + '%)';
	}
	return text;
}

function number(n) {
	try {
		return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
	} catch (e) {
		return String(n);
	}
}
