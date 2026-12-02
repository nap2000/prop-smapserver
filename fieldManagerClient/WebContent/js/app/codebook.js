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
var gTz = getTimezone();

$(document).ready(function() {

	setupUserProfile();
	localise.setlang();

	var params = new URLSearchParams(window.location.search);
	gSurveyId = parseInt(params.get('id'), 10);
	gLanguage = params.get('lang') || '';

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

	$('#cb_search').on('input', function() {
		filter($(this).val());
	});

	$('#cb_pdf').on('click', function() {
		var url = "/surveyKPI/codebook/" + gSurveyId + "/pdf?" + query();
		if($('#cb_orientation').val() === 'landscape') {
			url += "&landscape=true";
		}
		downloadFile(url);
	});

	$('.cb_export').on('click', function() {
		var standard = $(this).data('standard');
		downloadFile("/surveyKPI/codebook/" + gSurveyId + "/export?standard=" + encodeURIComponent(standard) + "&" + query());
	});

	load();
});

function query() {
	var q = "tz=" + encodeURIComponent(gTz);
	if(gLanguage) {
		q += "&language=" + encodeURIComponent(gLanguage);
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
	document.title = (localise.set["ft_codebook"] || 'Codebook') + ': ' + cb.surveyName;
	$('#cb_title').text((localise.set["ft_codebook"] || 'Codebook') + ': ' + cb.surveyName);

	// Language select
	var $lang = $('#cb_language').empty();
	(cb.languages || []).forEach(function(l) {
		$lang.append($('<option>').val(l).text(l));
	});
	$lang.val(cb.language);

	// Study details
	var $study = $('#cb_study').empty();
	studyRow($study, "cbk_survey", cb.surveyName);
	studyRow($study, "cbk_ident", cb.surveyIdent);
	studyRow($study, "cbk_version", cb.version);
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
		addSection($toc, $sections, 'cb_s' + idx++, localise.set["cbk_meta"] || 'Metadata', null, cb.meta);
	}
	(cb.forms || []).forEach(function(f) {
		var heading;
		if(f.repeatName) {
			heading = (localise.set["cbk_repeat"] || 'Repeat') + ': '
				+ (f.repeatLabel ? f.repeatLabel + ' (' + f.repeatName + ')' : f.repeatName);
		} else {
			heading = (localise.set["cbk_form"] || 'Form') + ': ' + f.name;
		}
		addSection($toc, $sections, 'cb_s' + idx++, heading, f, f.variables);
	});

	$('#cb_content').removeClass('d-none');
	filter($('#cb_search').val());
}

function studyRow($tbody, key, value) {
	$tbody.append($('<tr>')
		.append($('<th>').text(localise.set[key] || key))
		.append($('<td dir="auto">').text(value === undefined || value === null ? '' : value)));
}

function addSection($toc, $sections, id, heading, form, variables) {

	$toc.append($('<li>').append($('<a>').attr('href', '#' + id).attr('dir', 'auto').text(heading)));

	var $section = $('<section class="cb-section">').attr('id', id);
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
	var $tr = $('<tr class="cb-var">').data('search', searchText(v));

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
	$tr.append($q);

	var $values = $('<td>');
	if(v.choices) {
		if(v.choices.length === 0) {
			$values.append($('<span class="cb-sub">').text(localise.set["cbk_no_choices"] || 'No choices'));
		} else {
			var $ul = $('<ul class="cb-choices">');
			v.choices.forEach(function(c) {
				$ul.append($('<li>')
					.append($('<span class="cb-code">').text(c.value))
					.append(document.createTextNode(' = '))
					.append($('<span dir="auto">').text(c.label || '')));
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

function addRule($td, key, value, isText) {
	if(value) {
		$td.append($('<div>')
			.append($('<span class="cb-rule-label">').text((localise.set[key] || key) + ': '))
			.append($('<span>').addClass(isText ? '' : 'cb-expr').attr('dir', 'auto').text(value)));
	}
}

function searchText(v) {
	var parts = [v.name, v.label, v.hint, v.type, v.format, v.listName, v.group];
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
