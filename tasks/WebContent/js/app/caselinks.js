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
 * The Links tab of a record in the console: the cases linked to it, adding a link and removing one
 * Everything from the server is written with .text() or as attribute values set through jQuery
 */

"use strict";

import $ from "jquery";
import localise from "localise";
import { addHourglass, removeHourglass, handleLogout } from "common";

var gRecord;		// {sId, instanceid, tz, changed}
var gSurveysLoaded = false;
var gSelected;		// The record chosen to link to

export function initCaseLinks() {
	$('#cl_add_btn').on('click', function(e) {
		e.preventDefault();
		openAddDialog();
	});
	$('#cl_search_btn').on('click', function(e) {
		e.preventDefault();
		search();
	});
	$('#cl_q').on('keydown', function(e) {
		if(e.key === 'Enter') {
			e.preventDefault();
			search();
		}
	});
	$('#cl_survey').on('change', function() {
		$('#cl_results').empty();
		gSelected = undefined;
	});
	$('#cl_results').on('click', 'tr', function() {
		$('#cl_results tr').removeClass('table-primary');
		$(this).addClass('table-primary');
		gSelected = $(this).data('instanceid');
	});
	$('#cl_save').on('click', function(e) {
		e.preventDefault();
		addLink();
	});
	$('#cl_table').on('click', '.cl_remove', function(e) {
		e.preventDefault();
		if(confirm(localise.set["cl_remove_confirm"])) {
			removeLink($(this).data('id'));
		}
	});
}

/*
 * Show the links of the record that is open
 */
export function showCaseLinks(sId, instanceid, tz, changed) {
	gRecord = { sId: sId, instanceid: instanceid, tz: tz, changed: changed };
	$('#cl_table tbody').empty();
	$('#cl_hidden, #cl_none').addClass('d-none');
	$('#links_count').text('');
	$.ajax({
		url: '/surveyKPI/caselinks/' + encodeURIComponent(sId) + '?instanceid=' + encodeURIComponent(instanceid)
			+ '&tz=' + encodeURIComponent(tz),
		dataType: 'json',
		cache: false,
		success: function(data) {
			if(handleLogout(data)) {
				render(data);
			}
		},
		error: function(xhr) {
			if(xhr.readyState == 0 || xhr.status == 0) {
				return;
			}
			$('#cl_none').removeClass('d-none').text(localise.set["c_error"] + ': ' + xhr.status);
		}
	});
}

function render(data) {
	var $body = $('#cl_table tbody').empty(),
		links = data.links || [];

	$('#links_count').text(links.length ? links.length : '');
	$('#cl_none').toggleClass('d-none', links.length > 0).text(localise.set["cl_none"]);
	if(data.hidden > 0) {
		$('#cl_hidden').removeClass('d-none').text(localise.set["cl_hidden"].replace('%s1', data.hidden));
	}

	links.forEach(function(l) {
		var $tr = $('<tr>'),
			$open = $('<a class="btn btn-sm btn-outline-primary">'),
			$remove = $('<button type="button" class="btn btn-sm btn-outline-danger cl_remove ms-1">');

		$open.attr('href', '/app/tasks/managed_forms.html?id=' + encodeURIComponent(l.sId)
			+ '&instanceid=' + encodeURIComponent(l.instanceid)).text(localise.set["cl_open"]);
		$remove.data('id', l.id).text(localise.set["cl_remove"]);

		$tr.append($('<td>').text(localise.set["cl_" + l.relation] || l.relation));
		$tr.append($('<td>').text(l.surveyName || ''));
		$tr.append($('<td>').text(l.key ? l.key : '#' + l.prikey));
		$tr.append($('<td>').text(l.deleted ? localise.set["c_deleted"] : (l.closed ? localise.set["c_closed"] : localise.set["cl_open_status"])));
		$tr.append($('<td>').text(l.assigned || ''));
		$tr.append($('<td>').text(l.note || ''));
		$tr.append($('<td>').text((l.createdBy || '') + ' ' + (l.createdAt || '')));
		$tr.append($('<td class="text-nowrap">').append($open).append($remove));
		$body.append($tr);
	});
}

function openAddDialog() {
	gSelected = undefined;
	$('#cl_msg').addClass('d-none').text('');
	$('#cl_q, #cl_note').val('');
	$('#cl_type').val('related');
	$('#cl_results').empty();
	if(!gSurveysLoaded) {
		loadSurveys();
	} else {
		$('#cl_survey').val(String(gRecord.sId));
	}
	window.bsModalShow('#caseLinkDialog');
}

/*
 * The surveys the user can see, the open record's selected
 */
function loadSurveys() {
	addHourglass();
	$.ajax({
		url: '/surveyKPI/surveys',
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				var $sel = $('#cl_survey').empty();
				(data || []).forEach(function(s) {
					$sel.append($('<option>').attr('value', s.id).text((s.projectName || '') + ' : ' + (s.displayName || '')));
				});
				$sel.val(String(gRecord.sId));
				gSurveysLoaded = true;
			}
		},
		error: function(xhr) {
			removeHourglass();
			if(xhr.readyState == 0 || xhr.status == 0) {
				return;
			}
			showMsg(localise.set["c_error"] + ': ' + xhr.status);
		}
	});
}

function search() {
	var sId = $('#cl_survey').val();
	if(!sId) {
		return;
	}
	gSelected = undefined;
	addHourglass();
	$.ajax({
		url: '/surveyKPI/caselinks/search/' + encodeURIComponent(sId) + '?q=' + encodeURIComponent($('#cl_q').val().trim())
			+ '&tz=' + encodeURIComponent(gRecord.tz),
		dataType: 'json',
		cache: false,
		success: function(data) {
			removeHourglass();
			if(handleLogout(data)) {
				var $body = $('#cl_results').empty();
				if(!data || data.length === 0) {
					$body.append($('<tr>').append($('<td colspan="3" class="text-muted">').text(localise.set["cl_no_results"])));
					return;
				}
				data.forEach(function(c) {
					if(c.instanceid === gRecord.instanceid) {
						return;
					}
					var $tr = $('<tr role="button">').data('instanceid', c.instanceid);
					$tr.append($('<td>').text(c.key ? c.key : '#' + c.prikey));
					$tr.append($('<td>').text(c.summary || ''));
					$tr.append($('<td class="text-nowrap">').text(c.uploaded || ''));
					$body.append($tr);
				});
			}
		},
		error: function(xhr) {
			removeHourglass();
			if(xhr.readyState == 0 || xhr.status == 0) {
				return;
			}
			showMsg(localise.set["c_error"] + ': ' + xhr.status);
		}
	});
}

function addLink() {
	if(!gSelected) {
		showMsg(localise.set["cl_select"]);
		return;
	}
	addHourglass();
	$.ajax({
		type: 'POST',
		url: '/surveyKPI/caselinks',
		data: {
			sId: gRecord.sId,
			instanceid: gRecord.instanceid,
			toSId: $('#cl_survey').val(),
			toInstanceid: gSelected,
			type: $('#cl_type').val(),
			note: $('#cl_note').val().trim(),
			tz: gRecord.tz
		},
		cache: false,
		success: function() {
			removeHourglass();
			window.bsModalHide('#caseLinkDialog');
			refresh();
		},
		error: function(xhr) {
			removeHourglass();
			if(xhr.readyState == 0 || xhr.status == 0) {
				return;
			}
			showMsg(xhr.responseText || (localise.set["c_error"] + ': ' + xhr.status));
		}
	});
}

function removeLink(id) {
	addHourglass();
	$.ajax({
		type: 'POST',
		url: '/surveyKPI/caselinks/' + encodeURIComponent(id) + '/remove',
		data: { tz: gRecord.tz },
		cache: false,
		success: function() {
			removeHourglass();
			refresh();
		},
		error: function(xhr) {
			removeHourglass();
			if(xhr.readyState == 0 || xhr.status == 0) {
				return;
			}
			alert(xhr.responseText || (localise.set["c_error"] + ': ' + xhr.status));
		}
	});
}

function refresh() {
	showCaseLinks(gRecord.sId, gRecord.instanceid, gRecord.tz, gRecord.changed);
	if(typeof gRecord.changed === 'function') {
		gRecord.changed();
	}
}

function showMsg(msg) {
	$('#cl_msg').text(msg).removeClass('d-none');
}
