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

/*
 * The People tab of the case settings: which questions of the bundle hold the people a case mentions, and how far
 * indexing of the existing records has got.
 * Everything from the server is written with .text() or .val(), or as attribute values set through jQuery
 */

"use strict";

import globals from './globals.js';
import localise from './localise.js';
import { addHourglass, removeHourglass, handleLogout } from './common.js';

const $ = window.$;

var gForms = [];		// [{form, questions: [{column, name, type, pii}]}]
var gTimer;

export function initPersonRoles() {
	$('#pr_add').on('click', function() {
		addRole({ form: 'main', nameQuestions: [] });
		$('#pr_msg').addClass('d-none');
	});
	$('#pr_roles').on('click', '.pr_del', function() {
		$(this).closest('.pr_role').remove();
		$('#pr_msg').addClass('d-none');
	});
	$('#pr_roles').on('change', '.pr_form', function() {
		var $role = $(this).closest('.pr_role');
		fillQuestions($role, $(this).val(), readRole($role));
	});
	$('#pr_save').on('click', function() {
		save();
	});
}

/*
 * Show the roles of the bundle of the current survey
 */
export function showPersonRoles() {
	$('#pr_msg').addClass('d-none');
	$.ajax({
		url: '/surveyKPI/persons/questions/' + encodeURIComponent(globals.gCurrentSurvey),
		dataType: 'json',
		cache: false,
		success: function(data) {
			if(handleLogout(data)) {
				gForms = data || [];
				var roles = (globals.gCmSettings && globals.gCmSettings.settings
					&& globals.gCmSettings.settings.personRoles) || [];
				$('#pr_roles').empty();
				roles.forEach(addRole);
				$('#pr_nopii').toggleClass('d-none', hasPii());
				showStatus();
			}
		},
		error: function(xhr) {
			if(xhr.readyState == 0 || xhr.status == 0) {
				return;
			}
			showMsg(localise.set["c_error"] + ': ' + xhr.status, false);
		}
	});
}

function hasPii() {
	return gForms.some(function(f) {
		return f.questions.some(function(q) { return q.pii; });
	});
}

function addRole(r) {
	var $role = $('<div class="pr_role border rounded p-3 mb-3">'),
		$row1 = $('<div class="row g-2 mb-2">'),
		$form = $('<select class="form-select pr_form">');

	gForms.forEach(function(f) {
		$form.append($('<option>').val(f.form).text(f.form === 'main' ? localise.set["pi_main_form"] : f.form));
	});
	$form.val(r.form || 'main');

	$row1.append(col(4, localise.set["pi_role_name"], $('<input type="text" class="form-control pr_name" maxlength="100">').val(r.name || '')));
	$row1.append(col(4, localise.set["pi_role_q"], $('<select class="form-select pr_roleq">')));
	$row1.append(col(4, localise.set["c_form"], $form));
	$role.append($row1);

	var $row2 = $('<div class="row g-2 mb-2">');
	$row2.append(col(4, localise.set["pi_name_qs"], $('<select class="form-select pr_names" multiple size="3">')));
	$row2.append(col(2, localise.set["pi_dob"], $('<select class="form-select pr_dob">')));
	$row2.append(col(2, localise.set["pi_phone"], $('<select class="form-select pr_phone">')));
	$row2.append(col(2, localise.set["pi_id"], $('<select class="form-select pr_id">')));
	$row2.append(col(2, localise.set["c_email"], $('<select class="form-select pr_email">')));
	$role.append($row2);

	$role.append($('<button type="button" class="btn btn-sm btn-outline-danger pr_del">').text(localise.set["c_del"]));
	$('#pr_roles').append($role);
	fillQuestions($role, $form.val(), r);
}

function col(width, label, $input) {
	return $('<div>').addClass('col-md-' + width)
		.append($('<label class="form-label small">').text(label))
		.append($input);
}

/*
 * The questions of the role's form: any for the question that holds the role, those marked as personal data for
 * the others
 */
function fillQuestions($role, form, r) {
	var f = gForms.find(function(x) { return x.form === form; }),
		qs = f ? f.questions : [];

	function options($sel, piiOnly, multiple) {
		$sel.empty();
		if(!multiple) {
			$sel.append($('<option>').val('').text(''));
		}
		qs.forEach(function(q) {
			if(!piiOnly || q.pii) {
				$sel.append($('<option>').val(q.column).text(q.name));
			}
		});
	}
	options($role.find('.pr_roleq'), false, false);
	options($role.find('.pr_names'), true, true);
	['dob', 'phone', 'id', 'email'].forEach(function(k) {
		options($role.find('.pr_' + k), true, false);
	});
	$role.find('.pr_roleq').val(r.roleQuestion || '');
	$role.find('.pr_names').val(r.nameQuestions || []);
	$role.find('.pr_dob').val(r.dobQuestion || '');
	$role.find('.pr_phone').val(r.phoneQuestion || '');
	$role.find('.pr_id').val(r.idQuestion || '');
	$role.find('.pr_email').val(r.emailQuestion || '');
}

function readRole($role) {
	return {
		name: $role.find('.pr_name').val().trim() || undefined,
		roleQuestion: $role.find('.pr_roleq').val() || undefined,
		form: $role.find('.pr_form').val(),
		nameQuestions: $role.find('.pr_names').val() || [],
		dobQuestion: $role.find('.pr_dob').val() || undefined,
		phoneQuestion: $role.find('.pr_phone').val() || undefined,
		idQuestion: $role.find('.pr_id').val() || undefined,
		emailQuestion: $role.find('.pr_email').val() || undefined
	};
}

/*
 * The current settings are sent back with the roles, so a save from this tab changes only the roles
 */
function save() {
	var roles = [];
	$('#pr_roles .pr_role').each(function() {
		roles.push(readRole($(this)));
	});
	var settings = $.extend({}, (globals.gCmSettings && globals.gCmSettings.settings) || {});
	settings.personRoles = roles;

	addHourglass();
	$.ajax({
		type: 'POST',
		contentType: 'application/x-www-form-urlencoded',
		cache: false,
		url: '/surveyKPI/cases/settings/' + encodeURIComponent(globals.gCmSettings.group_survey_ident),
		data: { settings: JSON.stringify(settings) },
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				globals.gCmSettings.settings.personRoles = roles;
				showMsg(localise.set["msg_upd"], true);
				showStatus();
			}
		},
		error: function(xhr) {
			removeHourglass();
			if(xhr.readyState == 0 || xhr.status == 0) {
				return;
			}
			showMsg(xhr.responseText || localise.set["c_error"], false);
		}
	});
}

function showMsg(msg, ok) {
	$('#pr_msg').removeClass('d-none alert-success alert-danger').addClass(ok ? 'alert-success' : 'alert-danger').text(msg);
}

/*
 * How far indexing of the existing records has got, checked again while it is running
 */
function showStatus() {
	clearTimeout(gTimer);
	$.ajax({
		url: '/surveyKPI/persons/status/' + encodeURIComponent(globals.gCurrentSurvey),
		dataType: 'json',
		cache: false,
		success: function(s) {
			if(!handleLogout(s)) {
				return;
			}
			var text = localise.set["pi_status"].replace('%s1', s.people || 0).replace('%s2', s.mentions || 0);
			if(s.total !== undefined && !s.finished) {
				text += ' ' + localise.set["pi_indexing"].replace('%s1', s.done || 0).replace('%s2', s.total || 0);
				if($('#peoplePanel').is(':visible')) {
					gTimer = setTimeout(showStatus, 5000);
				}
			}
			$('#pr_status').text(text);
		}
	});
}
